import { NotificacaoService } from '../marketplace/notificacaoService';
import { Prisma } from '@prisma/client';
import { CpfCorrecaoService } from './cpfCorrecaoService';
import { normalizarChavePix } from '../../utils/chavePix';
import { prisma } from '../../prismaClient';
import { MelhorEnvioService } from '../marketplace/melhorEnvioService';
import { FiscalService } from '../fiscal/fiscalService';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { exigirSenhaAtual } from '../security/confirmacaoDeSenha';
import { RotaService } from '../marketplace/rotaService';
import { assertSlugAvailable } from '../../utils/slugValidation';
import { buildHorariosPatch, HorariosInput } from '../../utils/horarioComercial';
import { isValidCpf, parseEntregaCidades, replaceEntregaCidades } from '../marketplace/marketplaceUtils';

export class UserProfileService {
    /**
     * Append a new name row to usuario_nome. Latest row by timestamp = current name.
     */
    static async updateNome(usuarioId: string, nome: string) {
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2) {
            throw new ValidationError('Nome deve ter ao menos 2 caracteres');
        }
        if (trimmed.length > 255) {
            throw new ValidationError('Nome muito longo (máximo 255 caracteres)');
        }
        await prisma.usuarioNome.create({
            data: { usuario_id: usuarioId, nome: trimmed },
        });
        return { nome: trimmed };
    }

    /**
     * Append a new bio row to usuario_bio (append-only history). Latest row by
     * created_at = current bio. An empty string clears the displayed bio.
     */
    static async updateBio(usuarioId: string, bio: string) {
        const trimmed = (bio ?? '').trim();
        if (trimmed.length > 2000) {
            throw new ValidationError('Bio muito longa (máximo 2000 caracteres)');
        }
        await prisma.usuarioBio.create({
            data: { usuario_id: usuarioId, bio: trimmed },
        });
        return { bio: trimmed };
    }

    /**
     * Set the user's username_slug. Validates regex (lowercase letters/numbers/hyphens, ≥2 chars)
     * and uniqueness across the usuario table.
     */
    static async updateSlug(usuarioId: string, slug: string) {
        const normalized = await assertSlugAvailable(slug, { excludeUserId: usuarioId });
        await prisma.$transaction(async (tx) => {
            const atual = await tx.usuario.findUnique({ where: { id: usuarioId }, select: { username_slug: true } });
            await tx.usuario.update({
                where: { id: usuarioId },
                data: { username_slug: normalized },
            });
            // Histórico append-only do @ (auditoria): uma linha por valor
            // assumido. Re-salvar o mesmo @ não gera linha. Conta que ainda
            // não tem histórico (anterior à tabela) ganha o @ antigo como
            // 'backfill' antes da troca, para a trilha não começar no meio.
            if (atual?.username_slug !== normalized) {
                if (atual?.username_slug) {
                    const tem = await tx.usuarioUsernameSlug.count({ where: { usuario_id: usuarioId } });
                    if (tem === 0) {
                        await tx.usuarioUsernameSlug.create({
                            data: { usuario_id: usuarioId, username_slug: atual.username_slug, origem: 'backfill', registrado_por: usuarioId },
                        });
                    }
                }
                await tx.usuarioUsernameSlug.create({
                    data: { usuario_id: usuarioId, username_slug: normalized, origem: 'alteracao', registrado_por: usuarioId },
                });
            }
        });
        return { username_slug: normalized };
    }

    /** Histórico do @ de uma conta, mais recente primeiro (auditoria). */
    static async slugHistorico(usuarioId: string) {
        const rows = await prisma.usuarioUsernameSlug.findMany({
            where: { usuario_id: usuarioId },
            orderBy: { timestamp: 'desc' },
            select: { id: true, username_slug: true, timestamp: true, origem: true, registrado_por: true },
        });
        return rows;
    }

    /**
     * Mark an existing image (which the user has uploaded) as their on-display
     * avatar. Appends a new usuario_imagem row; older rows are kept as history.
     */
    static async setAvatar(usuarioId: string, imagemId: string) {
        if (!imagemId) throw new ValidationError('imagem_id é obrigatório');

        const imagem = await prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted) throw new NotFoundError('Imagem');
        if (imagem.uploaded_by !== usuarioId) {
            throw new ValidationError('Você só pode usar imagens que você mesmo enviou');
        }

        await prisma.usuarioImagem.create({
            data: {
                usuario_id: usuarioId,
                imagem_id: imagemId,
                modified_by: usuarioId,
                on_display: true,
            },
        });
        return { imagem_id: imagemId };
    }

    /**
     * Return the URL of the user's current avatar (most recent usuario_imagem
     * row where on_display=true). Returns null if no avatar has been set or
     * the linked image has been deleted.
     */
    static async getCurrentAvatarUrl(usuarioId: string): Promise<string | null> {
        const row = await prisma.usuarioImagem.findFirst({
            where: { usuario_id: usuarioId, on_display: true },
            orderBy: { timestamp: 'desc' },
            select: { imagem: { select: { imagem_url: true, deleted: true } } },
        });
        if (!row || row.imagem.deleted) return null;
        return row.imagem.imagem_url;
    }

    /**
     * Return all profile data needed by the perfil page in one round-trip.
     */
    static async getFullProfile(usuarioId: string) {
        const user = await prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                id: true,
                email: true,
                username_slug: true,
                website: true,
                cpf: true,
                pix_key: true,
                pix_key_type: true,
                // A edição do perfil é onde o toggle público/privado vive agora.
                perfil_publico: true,
                // Os outros dois interruptores da tela. `perfil_mostra_grupos`
                // faltava aqui (2026-11-09): gravava, mas a tela reabria sempre
                // com ele desligado.
                perfil_mostra_grupos: true,
                // 2026-12-05 (D116): chave "aparecer em outras feirinhas".
                anuncios_viajam: true,
                entrega_local_valor: true,
                entrega_local_km_valor: true,
                envio_correios: true,
                despacho_com_seguro: true,
                retirada_local: true,
                horario_pedidos_inicio: true,
                horario_pedidos_fim: true,
                horario_pedidos_dias: true,
                horario_entregas_inicio: true,
                horario_entregas_fim: true,
                horario_entregas_dias: true,
                usuario_nomes: {
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                    select: { nome: true },
                },
                usuario_bios: {
                    orderBy: { created_at: 'desc' },
                    take: 1,
                    select: { bio: true },
                },
            },
        });
        if (!user) throw new NotFoundError('Usuário');

        const avatarUrl = await this.getCurrentAvatarUrl(usuarioId);
        const entregaCidades = await prisma.entregaLocalCidade.findMany({
            where: { usuario_id: usuarioId },
            orderBy: [{ uf: 'asc' }, { cidade: 'asc' }],
            select: { cidade: true, uf: true, ibge_code: true },
        });
        const cadastroFiscal = await FiscalService.getCadastro({ usuarioId }, { cru: true });
        const { usuario_nomes, usuario_bios, ...rest } = user;
        return {
            ...rest,
            nome: usuario_nomes[0]?.nome ?? null,
            bio: usuario_bios[0]?.bio ?? null,
            avatar_url: avatarUrl,
            entrega_cidades: entregaCidades,
            // Cadastro fiscal (crus — é o próprio dono lendo).
            cadastro_fiscal: cadastroFiscal,
        };
    }

    /**
     * Set/clear the seller's daily windows ('HH:MM' pairs). The pedidos window
     * gates the user's listings in the feirinha; entregas is informational.
     * Fields absent from `input` are left untouched.
     */
    static async updateHorarios(usuarioId: string, input: HorariosInput) {
        const patch = buildHorariosPatch(input);
        return prisma.usuario.update({
            where: { id: usuarioId },
            data: patch,
            select: {
                horario_pedidos_inicio: true,
                horario_pedidos_fim: true,
                horario_pedidos_dias: true,
                horario_entregas_inicio: true,
                horario_entregas_fim: true,
                horario_entregas_dias: true,
            },
        });
    }

    /**
     * Dados de recebimento do vendedor: CPF (Tier 0 — exigido pela fila de
     * aprovação), chave Pix (Tier 1 — sem ela os compradores não fecham
     * pedido). Campos ausentes ficam intocados; string vazia/null limpa.
     */
    static async updateRecebimento(
        usuarioId: string,
        input: {
            cpf?: string | null; pix_key?: string | null; pix_key_type?: string | null; senhaAtual?: string | null;
            /** D167: a senha já foi conferida na confirmação em duas etapas desta sessão (quem diz é o controller, nunca o corpo do pedido). */
            senhaConfirmada?: boolean;
        },
    ) {
        const data: Record<string, string | null> = {};
        if (input.cpf !== undefined) {
            const digits = (input.cpf ?? '').replace(/\D/g, '');
            if (digits && !isValidCpf(digits)) {
                throw new ValidationError('CPF inválido (confira os dígitos)');
            }
            // Um CPF, uma conta: o mesmo documento não pode estar em dois
            // perfis (o índice único parcial uq_usuario_cpf é a garantia no
            // banco; aqui é a checagem que devolve um erro que se entende em
            // vez de um 500). O catch do P2002 abaixo cobre a corrida.
            if (digits) {
                const dono = await prisma.usuario.findFirst({
                    where: { cpf: digits, id: { not: usuarioId } },
                    select: { id: true },
                });
                if (dono) throw new ValidationError('CPF já cadastrado em outra conta');
            }
            // D106: com pedido de venda em análise ou aprovado, o CPF só muda
            // por pedido de correção à moderação (CpfCorrecaoService).
            const atual = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { cpf: true } });
            await CpfCorrecaoService.exigirTrocaLivre(usuarioId, atual?.cpf ?? null, digits || null);
            data.cpf = digits || null;
        }
        if (input.pix_key !== undefined) {
            const trimmed = (input.pix_key ?? '').trim();
            if (trimmed.length > 255) throw new ValidationError('Chave Pix muito longa (máximo 255 caracteres)');
            // Receber dinheiro (Tier 1) exige o cadastro fiscal respondido.
            if (trimmed) await FiscalService.exigirCadastro({ usuarioId });
            data.pix_key = trimmed || null;
        }
        if (input.pix_key_type !== undefined) {
            const lowered = (input.pix_key_type ?? '').trim().toLowerCase();
            const valid = ['cpf', 'cnpj', 'email', 'telefone', 'aleatoria'];
            if (lowered && !valid.includes(lowered)) {
                throw new ValidationError(`Tipo de chave Pix inválido (válidos: ${valid.join(', ')})`);
            }
            data.pix_key_type = lowered || null;
        }
        // Mesma regra do grupo: a chave vai crua para o BR Code, então telefone
        // precisa do +55 e CPF/CNPJ só dígitos (utils/chavePix.ts). Chave e
        // tipo chegam em chamadas separadas; normaliza com o que ficar valendo.
        if (input.pix_key !== undefined || input.pix_key_type !== undefined) {
            const atual = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { pix_key: true, pix_key_type: true } });
            const chave = input.pix_key !== undefined ? (data.pix_key as string | null) : atual?.pix_key ?? null;
            const tipo = input.pix_key_type !== undefined ? (data.pix_key_type as string | null) : atual?.pix_key_type ?? null;
            data.pix_key = normalizarChavePix(chave, tipo);
            // A04-1: trocar ou tirar uma chave que JÁ recebe pede a senha de
            // novo. A primeira chave (cadastro de quem começa a vender) não.
            if (atual?.pix_key && atual.pix_key !== data.pix_key) {
                if (!input.senhaConfirmada) await exigirSenhaAtual(usuarioId, input.senhaAtual, 'trocar a chave Pix');
            }
        }
        if (Object.keys(data).length === 0) {
            throw new ValidationError('Ao menos um campo deve ser informado');
        }
        try {
            const antes = data.pix_key !== undefined
                ? (await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { pix_key: true } }))?.pix_key ?? null
                : undefined;
            const gravado = await prisma.usuario.update({
                where: { id: usuarioId },
                data,
                select: { cpf: true, pix_key: true, pix_key_type: true },
            });
            // A04-1 (revisão de 2026-12-21): trocar a chave de recebimento
            // desvia todo pagamento novo. A dona da conta é avisada — se não
            // foi ela (sessão alheia), descobre na hora, e não quando o
            // dinheiro faltar. A chave em si não vai no aviso.
            if (antes !== undefined && antes !== gravado.pix_key) {
                await NotificacaoService.emit({
                    usuarioId,
                    tipo: 'chave_pix_alterada',
                    titulo: 'Sua chave Pix de recebimento foi alterada',
                    corpo: 'Os próximos pagamentos irão para a chave nova. Se não foi você, troque a senha e confira a chave em Configurações.',
                    refTipo: 'usuario', refId: usuarioId, createdBy: usuarioId,
                });
            }
            return gravado;
        } catch (e) {
            // Corrida entre a checagem acima e o UPDATE: o índice único fala.
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' && /cpf/.test(String((e.meta as any)?.target ?? ''))) {
                throw new ValidationError('CPF já cadastrado em outra conta');
            }
            throw e;
        }
    }

    /**
     * Configuração de entrega do vendedor: taxa fixa da entrega local
     * (null = não oferece; 0 = grátis), opt-in de despacho pelos Correios,
     * opt-in de retirada no local (o comprador busca no endereço dele) e as
     * cidades que ele atende na entrega local (replace-all; vazio = só o
     * próprio município). O frete cotado/cobrado no checkout deriva daqui
     * (FreteService).
     */
    static async updateEntrega(
        usuarioId: string,
        input: {
            entrega_local_valor?: number | null;
            /** R$ por km de rota, somado à taxa (null ou 0 = só a taxa fixa). */
            entrega_local_km_valor?: number | null;
            envio_correios?: boolean;
            /** Despacho com seguro no valor dos produtos (só decide para quem vende sem nota). */
            despacho_com_seguro?: boolean;
            retirada_local?: boolean;
            entrega_cidades?: Array<{ cidade: string; uf: string; ibge_code?: string | null }>;
        },
    ) {
        const data: Record<string, unknown> = {};
        if (input.entrega_local_valor !== undefined) {
            if (input.entrega_local_valor != null && (!Number.isFinite(input.entrega_local_valor) || input.entrega_local_valor < 0)) {
                throw new ValidationError('Valor de entrega inválido');
            }
            data.entrega_local_valor = input.entrega_local_valor;
        }
        if (input.entrega_local_km_valor !== undefined) {
            const km = input.entrega_local_km_valor;
            if (km != null && (!Number.isFinite(km) || km < 0 || km > 999)) throw new ValidationError('Valor por km inválido');
            if (km != null && km > 0 && !RotaService.isConfigured()) {
                throw new ValidationError('O Delivery por km não está disponível neste servidor (falta o serviço de mapas)');
            }
            // 0 = sem valor por km: volta a ser só a taxa fixa.
            data.entrega_local_km_valor = km != null && km > 0 ? km : null;
        }
        if (input.envio_correios !== undefined) {
            // Correios exige emitir nota: cadastro respondido e perfil ≠ nao_contribuinte.
            if (input.envio_correios) await FiscalService.exigirPerfilParaCorreios({ usuarioId });
            // D117: despacho só pela conta do Melhor Envio de quem vende.
            if (input.envio_correios) await MelhorEnvioService.exigirConectada({ usuarioId });
            data.envio_correios = input.envio_correios;
        }
        if (input.retirada_local !== undefined) data.retirada_local = input.retirada_local;
        if (input.despacho_com_seguro !== undefined) data.despacho_com_seguro = input.despacho_com_seguro;
        const temCidades = input.entrega_cidades !== undefined;
        if (Object.keys(data).length === 0 && !temCidades) {
            throw new ValidationError('Ao menos um campo deve ser informado');
        }
        if (temCidades) {
            await replaceEntregaCidades({ usuarioId }, parseEntregaCidades(input.entrega_cidades));
        }
        const selectEntrega = { entrega_local_valor: true, entrega_local_km_valor: true, envio_correios: true, retirada_local: true, despacho_com_seguro: true } as const;
        const row = Object.keys(data).length > 0
            ? await prisma.usuario.update({ where: { id: usuarioId }, data, select: selectEntrega })
            : await prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId }, select: selectEntrega });
        const entrega_cidades = await prisma.entregaLocalCidade.findMany({
            where: { usuario_id: usuarioId },
            orderBy: [{ uf: 'asc' }, { cidade: 'asc' }],
            select: { cidade: true, uf: true, ibge_code: true },
        });
        return { ...row, entrega_cidades };
    }
}
