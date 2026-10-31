#!/usr/bin/env python3
"""
gerar-tabelas-para-diagramas.py — regenera banco_de_dados/tabelas_para_diagramas.sql
(DBML para dbdiagram.io) a partir do banco VIVO (dev por padrão), no mesmo
formato que o arquivo tinha à mão: cores por família, nota da tabela
(COMMENT + CHECKs), nota de cada coluna (COMMENT ON COLUMN), [pk] / [not null,
default] / [unique] / [ref: > tabela.coluna], e o bloco `indexes` com nome,
"Parcial: WHERE …" e "ordem: … DESC".

Por quê: o arquivo ficava para trás a cada migração (em 2026-10-26 estava um
mês atrasado: 14 tabelas faltando, 4 que já não existiam). Como
criacao_das_tabelas.sql é conferido contra o banco (check-schema-sql.sh), gerar
do banco é gerar do canônico.

Uso (do host, com o container `database` de pé):
    python3 scripts/gerar-tabelas-para-diagramas.py            # escreve o arquivo
    python3 scripts/gerar-tabelas-para-diagramas.py --stdout   # só imprime

Ordem: as tabelas que já estavam no arquivo mantêm a ordem; as novas entram no
fim, na ordem de criação do banco. Cor: a que a tabela já tinha; tabela nova
herda pela família do nome (ver FAMILIAS). Só lê o banco; nunca escreve nele.
"""
import os
import re
import subprocess
import sys
from datetime import date

AQUI = os.path.dirname(os.path.abspath(__file__))
ALVO = os.path.join(AQUI, '..', 'banco_de_dados', 'tabelas_para_diagramas.sql')
CONTAINER = os.environ.get('CONTAINER_DB', 'database')
DB = os.environ.get('DB_NAME', 'ecde_db')
DB_USER = os.environ.get('DB_USER', 'ecde_user')

# Cor por família, para tabela que ainda não está no arquivo (prefixo → cor).
FAMILIAS = [
    ('usuario', '#4B82B0'), ('conta_exclusao', '#4B82B0'),
    ('grupo', '#9B59B6'), ('assinatura', '#9B59B6'), ('afiliacao', '#9B59B6'), ('cupom', '#9B59B6'), ('plataforma', '#9B59B6'),
    ('produto', '#2ECC71'), ('vitrine', '#2ECC71'), ('entrega', '#2ECC71'), ('trabalho', '#2ECC71'), ('documento', '#2ECC71'), ('vendedor', '#2ECC71'),
    ('compra', '#c0392b'),
    ('pagamento', '#E74C3C'), ('repasse', '#E74C3C'), ('conta_bancaria', '#E74C3C'), ('denuncia', '#E74C3C'),
    ('card_historico', '#34495E'), ('avaliacao', '#2c3e50'),
    ('security', '#126E7A'), ('sessao', '#126E7A'), ('login', '#126E7A'), ('password', '#126E7A'), ('two_factor', '#126E7A'), ('device', '#126E7A'), ('forbidden', '#126E7A'), ('admin_action', '#126E7A'), ('tabela', '#126E7A'),
    ('auto_action', '#16a085'), ('ip_block', '#16a085'), ('suspicious', '#16a085'), ('user_activity', '#16a085'),
    ('notificacao', '#9b59b6'), ('push', '#9b59b6'),
    ('atividade', '#e67e22'), ('planta', '#e67e22'),
    ('especie', '#808080'), ('variedade', '#808080'),
    ('clima', '#e84393'), ('solo', '#e84393'), ('municipio', '#16A085'), ('observacao', '#16A085'), ('zarc', '#16A085'),
    ('imagem', '#000000'), ('cadastro_fiscal', '#8e44ad'),
    ('funcionalidade', '#6A1B9A'), ('acesso', '#7B1FA2'),
    ('endereco', '#011B4E'), ('politica', '#011B4E'), ('termos', '#011B4E'), ('unidade', '#011B4E'),
]
COR_PADRAO = '#7F8C8D'

SEP_CAMPO, SEP_LINHA = '\x1f', '\x1e'


def psql(sql: str) -> list[list[str]]:
    cmd = ['docker', 'exec', CONTAINER, 'sh', '-c',
           # Separadores de controle via printf: o sh do container não entende $'…'.
           f"PGPASSWORD=$(cat /run/secrets/db-password) psql -U {DB_USER} -d {DB} -tA -F \"$(printf '\\037')\" -R \"$(printf '\\036')\" -c \"{sql}\""]
    out = subprocess.run(cmd, capture_output=True, text=True, check=True).stdout
    # O último registro vem com um "\n" no fim — tira antes de separar os campos.
    return [r.strip('\n').split(SEP_CAMPO) for r in out.split(SEP_LINHA) if r.strip('\n')]


def esc(s: str) -> str:
    return s.replace('\\', '\\\\').replace("'", "\\'").replace('\n', ' ').strip()


def tipo(col: dict) -> str:
    t, udt = col['data_type'], col['udt_name']
    if t == 'character varying': return f"varchar({col['len']})" if col['len'] else 'varchar'
    if t == 'character': return f"char({col['len']})" if col['len'] else 'char'
    if t == 'timestamp without time zone': return f"timestamp({col['dtp']})" if col['dtp'] not in ('', '6') else 'timestamp'
    if t == 'timestamp with time zone': return 'timestamptz'
    if t == 'time without time zone': return 'time'
    if t == 'numeric': return f"decimal({col['prec']},{col['scale']})" if col['prec'] else 'decimal'
    if t == 'integer': return 'int'
    if t == 'double precision': return 'double'
    if t == 'real': return 'float'
    if t == 'ARRAY': return udt.lstrip('_') + '[]'
    if t == 'USER-DEFINED': return udt
    return t  # uuid, text, boolean, smallint, bigint, date, jsonb, json, bytea, inet


def default_dbml(d: str) -> str | None:
    if d is None or d == '': return None
    if d.startswith('gen_random_uuid'): return None  # [pk] já diz
    if d in ('CURRENT_TIMESTAMP', 'now()'): return '`CURRENT_TIMESTAMP`'
    m = re.match(r"^'(.*)'::[a-z ]+$", d)
    if m: return f"'{esc(m.group(1))}'"
    if re.match(r'^-?[0-9.]+$', d) or d in ('true', 'false'): return d
    return f'`{esc(d)}`'


def limpar_sql(expr: str) -> str:
    """Tira o ruído do pg_get_constraintdef/pg_indexes: casts, ANY(ARRAY[...]) → IN (...), parênteses externos."""
    e = re.sub(r'::(character varying|text|integer|numeric|smallint|boolean|date|timestamp without time zone)(\[\])?', '', expr)
    # Depois dos casts sobra "= ANY ((ARRAY[...]))" — um parêntese a mais que o tipo deixou.
    e = re.sub(r"= ANY \(\(?ARRAY\[(.*?)\]\)?\)", r'IN (\1)', e)
    e = re.sub(r"<> ALL \(\(?ARRAY\[(.*?)\]\)?\)", r'NOT IN (\1)', e)
    e = re.sub(r'\(([a-z_]+)\)', r'\1', e)  # (coluna) → coluna
    while e.startswith('(') and e.endswith(')'):
        prof, ok = 0, True
        for i, ch in enumerate(e):
            prof += (ch == '(') - (ch == ')')
            if prof == 0 and i < len(e) - 1: ok = False; break
        if not ok: break
        e = e[1:-1]
    return e.strip()


def notas_antigas(antigo: str) -> tuple[dict, dict]:
    """Notas escritas à mão no arquivo anterior (tabela e coluna), para quando o banco não tem COMMENT."""
    tab, col = {}, {}
    atual = None
    for linha in antigo.splitlines():
        m = re.match(r"^Table ([a-z_]+) \[.*?note: '((?:[^'\\]|\\.)*)'\]", linha)
        if m:
            atual = m.group(1)
            nota = m.group(2)
            if not nota.startswith('CHECK: '): tab[atual] = nota.split(' — CHECK: ')[0]
            continue
        if re.match(r'^Table ', linha): atual = re.match(r'^Table ([a-z_]+)', linha).group(1); continue
        m = re.match(r"^  ([a-z_]+) \S+ \[.*note: '((?:[^'\\]|\\.)*)'\]", linha)
        if m and atual: col.setdefault(atual, {})[m.group(1)] = m.group(2)
    return tab, col


def cor_de(nome: str, cores_antigas: dict) -> str:
    if nome in cores_antigas: return cores_antigas[nome]
    for prefixo, cor in FAMILIAS:
        if nome.startswith(prefixo): return cor
    return COR_PADRAO


def main() -> None:
    so_stdout = '--stdout' in sys.argv
    antigo = open(ALVO, encoding='utf-8').read() if os.path.exists(ALVO) else ''
    ordem_antiga = re.findall(r'^Table ([a-z_]+) ', antigo, re.M)
    nota_tab_antiga, nota_col_antiga = notas_antigas(antigo)
    cores_antigas = dict(re.findall(r'^Table ([a-z_]+) \[headercolor: (#[0-9A-Fa-f]+)', antigo, re.M))

    tabelas = [r[0] for r in psql("select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by c.oid")]
    cols: dict[str, list[dict]] = {t: [] for t in tabelas}
    for r in psql("select table_name, column_name, data_type, coalesce(character_maximum_length::text,''), coalesce(numeric_precision::text,''), coalesce(numeric_scale::text,''), coalesce(datetime_precision::text,''), is_nullable, coalesce(column_default,''), udt_name from information_schema.columns where table_schema='public' order by table_name, ordinal_position"):
        t, nome, dt, ln, prec, scale, dtp, nul, dflt, udt = r
        if t in cols: cols[t].append(dict(nome=nome, data_type=dt, len=ln, prec=prec, scale=scale, dtp=dtp, nullable=nul == 'YES', default=dflt, udt_name=udt))
    com_tab, com_col = {}, {}
    for r in psql("select c.relname, coalesce(a.attname,''), d.description from pg_description d join pg_class c on c.oid=d.objoid left join pg_attribute a on a.attrelid=c.oid and a.attnum=d.objsubid and d.objsubid>0 where c.relkind='r' and d.classoid='pg_class'::regclass"):
        t, a, desc = r
        (com_col.setdefault(t, {}).__setitem__(a, desc) if a else com_tab.__setitem__(t, desc))
    cons: dict[str, list[dict]] = {t: [] for t in tabelas}
    for r in psql("select c.conrelid::regclass::text, c.conname, c.contype, pg_get_constraintdef(c.oid), coalesce((select string_agg(a.attname, ',' order by k.ord) from unnest(c.conkey) with ordinality k(attnum, ord) join pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.attnum),''), case when c.confrelid<>0 then c.confrelid::regclass::text else '' end, coalesce((select string_agg(a.attname, ',' order by k.ord) from unnest(c.confkey) with ordinality k(attnum, ord) join pg_attribute a on a.attrelid=c.confrelid and a.attnum=k.attnum),'') from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public'"):
        t, nome, tipo_c, defn, colunas, ref_t, ref_c = r
        t = t.replace('public.', '').strip('"')
        if t in cons: cons[t].append(dict(nome=nome, tipo=tipo_c, defn=defn, cols=colunas.split(',') if colunas else [], ref_t=ref_t.replace('public.', '').strip('"'), ref_c=ref_c.split(',') if ref_c else []))
    idx: dict[str, list[dict]] = {t: [] for t in tabelas}
    for r in psql("select tablename, indexname, indexdef from pg_indexes where schemaname='public' order by tablename, indexname"):
        t, nome, defn = r
        if t in idx: idx[t].append(dict(nome=nome, defn=defn))

    ordem = [t for t in ordem_antiga if t in tabelas] + [t for t in tabelas if t not in ordem_antiga]
    out = [
        '// Database Schema for dbdiagram.io',
        '// Gerado do banco vivo (ecde_db) por scripts/gerar-tabelas-para-diagramas.py — o banco é conferido',
        '// contra criacao_das_tabelas.sql por scripts/check-schema-sql.sh, então isto é o canônico em DBML.',
        f'// Full UUID Schema - Auto-generated — {date.today().isoformat()}',
        '',
    ]
    for t in ordem:
        cs = cons[t]
        pk = next((c for c in cs if c['tipo'] == 'p'), None)
        pk_cols = pk['cols'] if pk else []
        uniques_simples = {c['cols'][0]: c for c in cs if c['tipo'] == 'u' and len(c['cols']) == 1}
        fks = {c['cols'][0]: c for c in cs if c['tipo'] == 'f' and len(c['cols']) == 1}
        checks = [c['defn'][len('CHECK '):].strip() for c in cs if c['tipo'] == 'c']
        checks = [limpar_sql(ch) for ch in checks]
        # Nota da tabela: COMMENT do banco; sem ele, a nota escrita à mão no arquivo anterior.
        nota_tab = com_tab.get(t) or ''
        partes = []
        if nota_tab: partes.append(esc(nota_tab))
        elif t in nota_tab_antiga: partes.append(nota_tab_antiga[t])
        if checks: partes.append('CHECK: ' + esc('; '.join(checks)))
        cab = f"Table {t} [headercolor: {cor_de(t, cores_antigas)}" + (f", note: '{' — '.join(partes)}'" if partes else '') + '] {'
        out.append(cab)
        for c in cols[t]:
            attrs = []
            if len(pk_cols) == 1 and c['nome'] == pk_cols[0]: attrs.append('pk')
            else:
                if not c['nullable']: attrs.append('not null')
                d = default_dbml(c['default'])
                if d is not None: attrs.append(f'default: {d}')
            if c['nome'] in uniques_simples and c['nome'] not in pk_cols: attrs.append('unique')
            fk = fks.get(c['nome'])
            if fk: attrs.append(f"ref: > {fk['ref_t']}.{fk['ref_c'][0]}")
            nota = com_col.get(t, {}).get(c['nome'])
            if nota: attrs.append(f"note: '{esc(nota)}'")
            elif c['nome'] in nota_col_antiga.get(t, {}): attrs.append(f"note: '{nota_col_antiga[t][c['nome']]}'")
            out.append(f"  {c['nome']} {tipo(c)}" + (f" [{', '.join(attrs)}]" if attrs else ''))
        linhas_idx = []
        if len(pk_cols) > 1: linhas_idx.append(f"    ({', '.join(pk_cols)}) [pk]")
        nomes_cons = {c['nome'] for c in cs}
        for i in idx[t]:
            if i['nome'] == (pk['nome'] if pk else None): continue
            m = re.match(r'CREATE (UNIQUE )?INDEX \S+ ON \S+ USING \w+ \((.*?)\)(?: WHERE (.*))?$', i['defn'])
            if not m: continue
            unico, expr, where = bool(m.group(1)), m.group(2), m.group(3)
            if i['nome'] in nomes_cons and unico and ',' not in expr and not where: continue  # já saiu como [unique]
            colunas = [p.strip() for p in expr.split(',')]
            descs = [p.replace(' DESC', '') for p in colunas if ' DESC' in p]
            nomes = [re.sub(r' (DESC|ASC)( NULLS (FIRST|LAST))?$', '', p).strip('"') for p in colunas]
            alvo = nomes[0] if len(nomes) == 1 else '(' + ', '.join(nomes) + ')'
            attrs = (['unique'] if unico else []) + [f"name: '{i['nome']}'"]
            notas = []
            if where: notas.append('Parcial: WHERE ' + esc(limpar_sql(where)))
            if descs: notas.append('ordem: ' + ', '.join(d.strip() + ' DESC' for d in descs))
            if notas: attrs.append(f"note: '{' — '.join(notas)}'")
            linhas_idx.append(f"    {alvo} [{', '.join(attrs)}]")
        if linhas_idx:
            out.append('  indexes {')
            out.extend(linhas_idx)
            out.append('  }')
        out.append('}')
        out.append('')
    texto = '\n'.join(out).rstrip('\n') + '\n'
    if so_stdout:
        sys.stdout.write(texto)
    else:
        open(ALVO, 'w', encoding='utf-8').write(texto)
        print(f'{ALVO}: {len(ordem)} tabelas')


if __name__ == '__main__':
    main()
