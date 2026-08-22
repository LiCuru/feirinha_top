#!/usr/bin/env python3
"""
smoke-fiscal-api.py — smoke test automatizado (via API) da sprint fiscal +
compra em nome do grupo, contra o banco de DEV já semeado com
scripts/seed-fiscal-smoke.ts. Roteiro humano: docs/SMOKE_TEST_FISCAL_E_COMPRA_POR_GRUPO.md

    python3 scripts/smoke-fiscal-api.py            # API em http://localhost:3000
    API=https://... python3 scripts/smoke-fiscal-api.py

Só stdlib. Cria pedidos de verdade no dev (ficam visíveis no app — é de
propósito: servem de material para o smoke manual no celular).
"""
import json, os, sys, urllib.request, urllib.error, datetime

API = os.environ.get('API', 'http://localhost:3000').rstrip('/')
PASS = 'Senha123!'
DEV = json.dumps({"user_agent": "smoke-fiscal", "device_type": "desktop", "screen_resolution": "1x1", "screen_color_depth": 24, "pixel_ratio": 1})
CNPJ_ASSOC, CNPJ_REDE, CNPJ_JOSE = '12345678000195', '98765432000198', '11222333000181'
CPF_ANA = '12345678909'
CNPJ_OTAVIO = '11444777000161'
UF_PR = '41'
results = []
INV = (400, 422)  # ValidationError do projeto responde 400; o guia fala em 422 — os dois valem

def api(method, path, token=None, body=None, headers=None, raw=False):
    h = {'Content-Type': 'application/json', 'x-device-info': DEV}
    if token: h['Authorization'] = f'Bearer {token}'
    if headers: h.update(headers)
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f'{API}{path}', data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            txt = r.read().decode()
            return r.status, (txt if raw else (json.loads(txt) if txt else None))
    except urllib.error.HTTPError as e:
        txt = e.read().decode()
        try: return e.code, json.loads(txt)
        except Exception: return e.code, txt

def login(email):
    st, d = api('POST', '/auth/login', body={'email': email, 'senha': PASS})
    assert st == 200 and d.get('sessionToken'), f'login {email}: {st} {d}'
    return d['sessionToken'], d['user']['id']

def check(nome, ok, detalhe=''):
    results.append((nome, ok, detalhe))
    print(('  ✓ ' if ok else '  ✗ ') + nome + (f'  — {detalhe}' if detalhe and not ok else ''))

def msg(d):
    return (d.get('error') or d.get('message') or json.dumps(d, ensure_ascii=False)) if isinstance(d, dict) else str(d)

def chave(emitente, modelo='55', uf=UF_PR, aamm=None, codigo='12345678'):
    aamm = aamm or datetime.date.today().strftime('%y%m')
    base = uf + aamm + emitente.rjust(14, '0') + modelo + '001' + '000000001' + '1' + codigo
    assert len(base) == 43
    peso, s = 2, 0
    for i in range(42, -1, -1):
        s += int(base[i]) * peso; peso = 2 if peso == 9 else peso + 1
    r = s % 11
    return base + str(0 if r < 2 else 11 - r)

# ── atores ────────────────────────────────────────────────────────────────────
print('login…')
T = {}; U = {}
for k, e in {
    'pedro': 'pedro.buyer@example.com', 'lia': 'lia.buyer@example.com',
    'maria': 'maria.seller@example.com', 'jose': 'jose.seller@example.com', 'ana': 'ana.seller@example.com',
    'carla': 'teste.compras.ger@acessos.example.com', 'vilma': 'teste.compras.ver@acessos.example.com',
    'nilo': 'teste.compras.nenhum@acessos.example.com', 'otavio': 'otavio.mei@acessos.example.com', 'estevao': 'teste.estranho@acessos.example.com',
}.items():
    T[k], U[k] = login(e)

st, grupos = api('GET', '/auth/grupos', T['carla'])
assert st == 200, grupos
G = {g['username_slug']: g for g in grupos}
REDE, ASSOC = G['rede-de-sementes-crioulas']['id'], G['associacao-feirinha-da-esquina']['id']
check('Carla vê compras_acesso=gerenciar nos dois grupos', all(G[s].get('compras_acesso') == 'gerenciar' for s in G), json.dumps({s: G[s].get('compras_acesso') for s in G}))

st, ends = api('GET', '/auth/profile/enderecos', T['pedro']); END_PEDRO = ends[0]['id'] if isinstance(ends, list) else ends['enderecos'][0]['id']
st, ends = api('GET', '/auth/profile/enderecos', T['carla']); END_CARLA = ends[0]['id'] if isinstance(ends, list) else ends['enderecos'][0]['id']
st, ends = api('GET', f'/auth/grupos/{REDE}/enderecos', T['carla'])
lst = ends if isinstance(ends, list) else ends.get('enderecos', [])
END_REDE = next((e['endereco_id'] if 'endereco_id' in e else e['id'] for e in lst), None)
assert END_REDE, f'Rede sem endereço: {ends}'

DONO = {'Tomate Orgânico': 'maria', 'Alface Crespa': 'maria', 'Ovos Caipira': 'jose', 'Café Especial': 'jose',
        'Banana Prata': 'ana', 'Muda de Manjericão': 'ana', 'Feijão do Mutirão': ('jose', ASSOC),
        'Geleia de Goiaba (pote)': 'otavio', 'Pão de Fermentação Natural': 'otavio'}
def variante(titulo):
    """Resolve pelo lado do VENDEDOR (/auth/produtos/meus): a busca pública some fora
    do horário de pedidos do vendedor (Maria 06–12h, Associação seg–sex)."""
    dono = DONO[titulo]; tok, hdr = (T[dono], None) if isinstance(dono, str) else (T[dono[0]], {'x-grupo-contexto': dono[1]})
    st, d = api('GET', '/auth/produtos/meus', tok, headers=hdr)
    items = d if isinstance(d, list) else d.get('items', [])
    it = next((i for i in items if i['titulo'] == titulo and i.get('ativo')), None)
    assert it, f'produto {titulo!r} não encontrado ({st}): {str(d)[:200]}'
    v = next(v for v in it['variantes'] if v.get('disponivel', 1) > 0)
    return v['id']
V = {t: variante(t) for t in DONO}

def comprar(token, titulo, endereco, grupo=None, fretes=None):
    body = {'itens': [{'produto_unidade_tipo_id': V[titulo], 'quantidade': 1}], 'endereco_id': endereco}
    if grupo: body['grupo_comprador_id'] = grupo
    if fretes: body['fretes'] = fretes
    return api('POST', '/auth/compras/carrinho', token, body)

def pagar_e_preparar(compra_id, seller):
    for p in ['confirmar-pagamento', 'separar', 'conferir']:
        st, d = api('POST', f'/auth/compras/{compra_id}/{p}', T[seller])
        assert st == 200, f'{p}: {st} {msg(d)}'
    return d

def entregar(compra_id, seller, body=None):
    return api('POST', f'/auth/compras/{compra_id}/entregar', T[seller], body or {})

# ── A. vendedor informal (Maria, nao_contribuinte) ─────────────────────────
print('\nA. Vendedor informal (Maria) vende a PF')
st, d = comprar(T['pedro'], 'Tomate Orgânico', END_PEDRO); assert st == 201, msg(d); c = d[0]
check('nota_fiscal.exigida = false para informal', c['nota_fiscal']['exigida'] is False)
check('comprador não pode pedir nota de informal', c['nota_fiscal']['pode_solicitar'] is False)
st, d = api('POST', f"/auth/compras/{c['id']}/solicitar-nota", T['pedro']); check('solicitar-nota ao informal → 400/422', st in INV, msg(d))
pagar_e_preparar(c['id'], 'maria')
st, d = entregar(c['id'], 'maria'); check('informal marca entregue SEM nota → 200', st == 200, msg(d))
check('arrependimento: tomate (perecível) → inelegível "perecivel"', d.get('arrependimento', {}).get('motivo_inelegivel') == 'perecivel', json.dumps(d.get('arrependimento')))

# ── B. MEI (José) local: nota só se o comprador pedir ───────────────────────
print('\nB. MEI (José) vende a PF, entrega local — comprador pede nota')
st, d = comprar(T['pedro'], 'Ovos Caipira', END_PEDRO); assert st == 201, msg(d); c = d[0]
check('MEI local: exigida=false no checkout', c['nota_fiscal']['exigida'] is False, json.dumps(c['nota_fiscal']))
d = pagar_e_preparar(c['id'], 'jose')
check('MEI local pago: pode_solicitar=true', d['nota_fiscal']['pode_solicitar'] is True, json.dumps(d['nota_fiscal']))
st, d = api('POST', f"/auth/compras/{c['id']}/solicitar-nota", T['lia']); check('terceiro pede nota → 403', st == 403, msg(d))
st, d = api('POST', f"/auth/compras/{c['id']}/solicitar-nota", T['pedro']); check('comprador pede nota → 200, motivo=solicitada', st == 200 and d['nota_fiscal']['motivo'] == 'solicitada', msg(d))
st, d2 = api('POST', f"/auth/compras/{c['id']}/solicitar-nota", T['pedro']); check('pedir de novo é idempotente', st == 200)
st, d = entregar(c['id'], 'jose'); check('entregue travado sem nota → 400/422', st in INV and 'nota' in msg(d).lower(), msg(d))
st, d = api('POST', f"/auth/compras/{c['id']}/nota-fiscal", T['jose'], {'chave': chave(CNPJ_JOSE, '65')[:-1] + '0'})
check('chave com DV errado → 400/422', st in INV, msg(d))
st, d = api('POST', f"/auth/compras/{c['id']}/nota-fiscal", T['jose'], {'chave': chave(CNPJ_ASSOC, '65')}); check('chave de outro emitente → 400/422', st in INV, msg(d))
st, d = api('POST', f"/auth/compras/{c['id']}/nota-fiscal", T['jose'], {'chave': chave(CNPJ_JOSE, '65', uf='35')}); check('chave de outra UF (SP) → 400/422', st in INV, msg(d))
st, d = api('POST', f"/auth/compras/{c['id']}/nota-fiscal", T['pedro'], {'chave': chave(CNPJ_JOSE, '65')}); check('comprador anexa nota → 403', st == 403, msg(d))
st, d = api('POST', f"/auth/compras/{c['id']}/nota-fiscal", T['jose'], {'chave': chave(CNPJ_JOSE, '65')}); check('NFC-e (65) válida do MEI → 200, anexada', st == 200 and d['nota_fiscal']['anexada'], msg(d))
st, d = entregar(c['id'], 'jose'); check('entregue com nota → 200', st == 200, msg(d))
st, d = api('GET', f"/auth/compras/{c['id']}", T['pedro']); check('comprador vê a chave no pedido', d['nota_fiscal']['chave'] is not None)

# ── C. MEI + Correios: nota exigida antes da postagem ───────────────────────
print('\nC. MEI (José) vende a PF pelos Correios')
st, d = comprar(T['pedro'], 'Café Especial', END_PEDRO, fretes=[{'usuario_vendedor_id': U['jose'], 'grupo_vendedor_id': None, 'metodo': 'correios'}])
if st == 201:
    c = d[0]
    check('Correios: nota exigida, motivo=correios', c['nota_fiscal']['exigida'] and c['nota_fiscal']['motivo'] == 'correios', json.dumps(c['nota_fiscal']))
    pagar_e_preparar(c['id'], 'jose')
    st, d = entregar(c['id'], 'jose', {'rastreio': 'AA123456789BR', 'custo_frete': 25.0}); check('postagem travada sem nota → 400/422 (nota)', st in INV and 'nota' in msg(d).lower(), msg(d))
else:
    check('checkout Correios (Café) disponível para Pedro', False, msg(d))

# ── D. Produtor com IE (Ana): nota sempre (flag de dispensa desligada) ──────
print('\nD. Produtor com IE (Ana) vende a PF')
st, d = comprar(T['pedro'], 'Banana Prata', END_PEDRO); assert st == 201, msg(d); c = d[0]
check('produtor_ie: exigida=true, motivo=perfil', c['nota_fiscal']['exigida'] and c['nota_fiscal']['motivo'] == 'perfil', json.dumps(c['nota_fiscal']))
pagar_e_preparar(c['id'], 'ana')
st, d = entregar(c['id'], 'ana'); check('entregue travado → 400/422', st in INV, msg(d))
st, d = api('POST', f"/auth/compras/{c['id']}/nota-fiscal", T['ana'], {'chave': chave(CPF_ANA, '55')}); check('NFP-e com emitente CPF (11 últimos dígitos) → 200', st == 200, msg(d))
st, d = entregar(c['id'], 'ana'); check('entregue com nota → 200', st == 200, msg(d))

# ── E. Grupo CNPJ (Associação) — anúncio grupo-branded ──────────────────────
print('\nE. Associação (CNPJ, obrigado_sempre) vende a PF')
st, d = comprar(T['pedro'], 'Feijão do Mutirão', END_PEDRO); assert st == 201, msg(d); c = d[0]
check('grupo CNPJ: exigida=true, motivo=perfil, emitente = grupo', c['nota_fiscal']['exigida'] and c['nota_fiscal']['motivo'] == 'perfil' and c['nota_fiscal']['vendedor_perfil_fiscal'] == 'obrigado_sempre', json.dumps(c['nota_fiscal']))
pagar_e_preparar(c['id'], 'maria')
st, d = entregar(c['id'], 'maria'); check('criadora marca entregue sem nota → 400/422', st in INV, msg(d))
st, d = api('POST', f"/auth/compras/{c['id']}/nota-fiscal", T['maria'], {'chave': chave(CNPJ_JOSE, '55')}); check('chave do CNPJ de José na venda da Associação → 400/422', st in INV, msg(d))
st, d = api('POST', f"/auth/compras/{c['id']}/nota-fiscal", T['maria'], {'chave': chave(CNPJ_ASSOC, '65')}); check('NFC-e do CNPJ da Associação → 200', st == 200, msg(d))
st, d = entregar(c['id'], 'maria'); check('entregue com nota → 200', st == 200, msg(d))

# ── F. Compra em nome do grupo (Rede compra de José) ────────────────────────
print('\nF. Compra em nome da Rede de Sementes (CNPJ) — Carla compra Geleia de Otávio (MEI, fora do grupo)')
st, d = comprar(T['nilo'], 'Geleia de Goiaba (pote)', END_REDE, grupo=REDE); check('membro sem compras (Nilo) → 403', st == 403, msg(d))
st, d = comprar(T['vilma'], 'Geleia de Goiaba (pote)', END_REDE, grupo=REDE); check('compras/visualizar (Vilma) → 403', st == 403, msg(d))
st, d = comprar(T['estevao'], 'Geleia de Goiaba (pote)', END_REDE, grupo=REDE); check('estranho → 403', st == 403, msg(d))
st, d = comprar(T['carla'], 'Geleia de Goiaba (pote)', END_CARLA, grupo=REDE); check('endereço pessoal da Carla → 400/422', st in INV and 'grupo' in msg(d).lower(), msg(d))
st, d = comprar(T['carla'], 'Ovos Caipira', END_REDE, grupo=REDE); check('Rede compra de José (membro da Rede) → auto-compra', st in INV and 'si mesmo' in msg(d), msg(d))
st, d = comprar(T['carla'], 'Banana Prata', END_REDE, grupo=REDE); check('Rede compra de Ana (criadora da Rede) → 400/422 auto-compra', st in INV and 'si mesmo' in msg(d), msg(d))
st, d = comprar(T['carla'], 'Alface Crespa', END_REDE, grupo=REDE); check('item de vendedora informal (Maria) → 400/422 com o nome do item', st in INV and 'Alface' in msg(d), msg(d))
st, d = comprar(T['carla'], 'Geleia de Goiaba (pote)', END_REDE, grupo=REDE); assert st == 201, msg(d); c = d[0]
check('sucesso: comprador_grupo com CNPJ da Rede', (c.get('comprador_grupo') or {}).get('cnpj') == '98.765.432/0001-98', json.dumps(c.get('comprador_grupo')))
check('nota exigida, motivo=comprador_cnpj, modelo_exigido=55', c['nota_fiscal']['motivo'] == 'comprador_cnpj' and c['nota_fiscal']['modelo_exigido'] == '55', json.dumps(c['nota_fiscal']))
check('pode_arrepender=false (empresa)', c['pode_arrepender'] is False and c['arrependimento']['motivo_inelegivel'] == 'empresa')
CG = c['id']
st, d = api('GET', '/auth/compras/minhas', T['carla']); check('Minhas compras (sem lente) NÃO lista a compra do grupo', st == 200 and all(x['id'] != CG for x in d))
st, d = api('GET', '/auth/compras/minhas', T['carla'], headers={'x-grupo-contexto': REDE}); check('sob a lente da Rede lista a compra', st == 200 and any(x['id'] == CG for x in d), msg(d))
st, d = api('GET', '/auth/compras/minhas', T['vilma'], headers={'x-grupo-contexto': REDE}); check('Vilma (visualizar) lista sob a lente', st == 200 and any(x['id'] == CG for x in d), msg(d))
st, d = api('GET', '/auth/compras/minhas', T['nilo'], headers={'x-grupo-contexto': REDE}); check('Nilo (sem compras) sob a lente → 403', st == 403, msg(d))
st, d = api('GET', f'/auth/compras/{CG}', T['vilma']); check('Vilma abre o pedido (lê)', st == 200, msg(d))
st, d = api('GET', f'/auth/compras/{CG}', T['nilo']); check('Nilo abre o pedido → 403', st == 403, msg(d))
st, d = api('POST', f'/auth/compras/{CG}/devolucao', T['carla'], {'motivo': 'teste'}); check('arrependimento em compra de grupo → 400/422', st in INV, msg(d))
st, d = api('GET', f'/auth/compras/{CG}', T['otavio']); check('Otávio vê comprador_grupo (destinatário da nota)', (d.get('comprador_grupo') or {}).get('razao_social') == 'Rede de Sementes Crioulas', json.dumps(d.get('comprador_grupo')))
pagar_e_preparar(CG, 'otavio')
st, d = entregar(CG, 'otavio'); check('entregue travado sem nota → 400/422', st in INV, msg(d))
st, d = api('POST', f'/auth/compras/{CG}/nota-fiscal', T['otavio'], {'chave': chave(CNPJ_OTAVIO, '65')}); check('NFC-e (65) para comprador CNPJ → 400/422', st in INV and '55' in msg(d), msg(d))
st, d = api('POST', f'/auth/compras/{CG}/nota-fiscal', T['otavio'], {'chave': chave(CNPJ_OTAVIO, '55')}); check('NF-e (55) → 200', st == 200, msg(d))
st, d = entregar(CG, 'otavio'); check('entregue com nota → 200', st == 200, msg(d))
st, d = api('POST', f'/auth/compras/{CG}/solicitar-nota', T['vilma']); check('Vilma (visualizar) tenta agir → 403', st == 403, msg(d))

print('\nG. Carla compra pela Associação (onde José é membro)')
st, d = comprar(T['carla'], 'Ovos Caipira', END_REDE, grupo=ASSOC); check('Associação comprando de José (membro) → 400/422 auto-compra (ou 422 endereço)', st in INV, msg(d))

# ── H. Arrependimento (CDC 49) ──────────────────────────────────────────────
print('\nH. Arrependimento — item não perecível, desistir antes de receber')
st, d = comprar(T['pedro'], 'Muda de Manjericão', END_PEDRO); assert st == 201, msg(d); c = d[0]
check('pending: não elegível (nao_pago)', c['arrependimento']['elegivel'] is False)
st, d = api('POST', f"/auth/compras/{c['id']}/confirmar-pagamento", T['ana']); assert st == 200, msg(d)
check('pago: elegível antes de receber', d['arrependimento']['elegivel'] is True, json.dumps(d['arrependimento']))
st, d = api('POST', f"/auth/compras/{c['id']}/devolucao", T['pedro'], {'motivo': 'desisti'}); check('desistir em pago → devolucao_solicitada', st == 200 and d['status'] == 'devolucao_solicitada', msg(d))

# ── I. CSV do operador ───────────────────────────────────────────────────────
print('\nI. CSV fiscal do operador')
hoje = datetime.date.today().isoformat()
st, d = api('GET', f'/auth/admin/fiscal/operacoes.csv?de={hoje}&ate={hoje}', T['pedro']); check('comprador comum → 403', st == 403, msg(d))
st, d = api('GET', f'/auth/admin/fiscal/operacoes.csv?de={hoje}&ate={hoje}', T['jose'], raw=True); check('operador (José, moderacao/gerenciar) → 200 CSV', st == 200 and 'pedido_id' in d, str(d)[:120])

# ── resumo ───────────────────────────────────────────────────────────────────
fails = [r for r in results if not r[1]]
print(f'\n{len(results) - len(fails)}/{len(results)} OK')
for n, _, det in fails: print(f'  FALHOU: {n} — {det}')
sys.exit(1 if fails else 0)
