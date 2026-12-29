import { Request, Response } from 'express';
import { estaConfirmada } from '../services/security/confirmacaoEmDuasEtapas';
import { doisFatoresExigidos } from '../middleware/doisFatoresParaAlterar';
import { GrupoService } from '../services/grupo/grupoService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

export const createGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { nome, slug, cnpj, pix_key, pix_key_type, is_vendedor } = req.body ?? {};
        if (typeof nome !== 'string') {
            res.status(400).json({ error: 'Nome do grupo é obrigatório' });
            return;
        }
        const grupo = await GrupoService.create(String(req.user.id), {
            nome,
            slug: typeof slug === 'string' ? slug : undefined,
            cnpj: typeof cnpj === 'string' ? cnpj : undefined,
            pix_key: typeof pix_key === 'string' ? pix_key : undefined,
            pix_key_type: typeof pix_key_type === 'string' ? pix_key_type : undefined,
            is_vendedor: typeof is_vendedor === 'boolean' ? is_vendedor : undefined,
        });
        res.status(201).json({ message: 'Grupo criado com sucesso', grupo });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const listMyGrupos = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const data = await GrupoService.listMine(String(req.user.id));
        res.status(200).json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** D79 (2026-11-01): o grupo da plataforma como entrada de consulta no seletor de lente. */
export const getGrupoConsulta = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        res.status(200).json({ grupo: await GrupoService.consultaPublica(String(req.user.id)) });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const getGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const grupo = await GrupoService.getById(req.params.grupoId, String(req.user.id));
        res.status(200).json(grupo);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Public grupo profile by slug — unauthenticated, linked from product cards. */
export const getGrupoPublicoBySlug = async (req: Request, res: Response): Promise<void> => {
    try {
        res.status(200).json(await GrupoService.getPublicBySlug(req.params.username_slug));
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** The caller's own grants on the grupo — drives the per-surface access tags. */
export const getMinhasPermissoesGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const data = await GrupoService.getOwnPermissions(req.params.grupoId, String(req.user.id));
        res.status(200).json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Set the grupo's description (append-only GrupoBio history). */
export const updateGrupoBio = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const bio = typeof req.body?.bio === 'string' ? req.body.bio : '';
        const data = await GrupoService.updateBio(req.params.grupoId, String(req.user.id), bio);
        res.status(200).json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Set/clear the grupo's horário dos pedidos / das entregas windows. */
export const updateGrupoHorarios = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const data = await GrupoService.updateHorarios(req.params.grupoId, String(req.user.id), req.body ?? {});
        res.status(200).json({ message: 'Horários atualizados com sucesso', ...data });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const updateGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { slug, cnpj, pix_key, pix_key_type, is_vendedor } = req.body ?? {};
        const update: any = {};
        if (slug !== undefined) update.slug = typeof slug === 'string' ? slug : null;
        if (cnpj !== undefined) update.cnpj = typeof cnpj === 'string' ? cnpj : null;
        if (pix_key !== undefined) update.pix_key = typeof pix_key === 'string' ? pix_key : null;
        if (pix_key_type !== undefined) update.pix_key_type = typeof pix_key_type === 'string' ? pix_key_type : null;
        if (typeof req.body?.senhaAtual === 'string') update.senhaAtual = req.body.senhaAtual;
        // D167: senha já conferida na confirmação em duas etapas desta sessão.
        if (doisFatoresExigidos() && estaConfirmada(req.sessionId, String(req.user.id), { senha: true })) update.senhaConfirmada = true;
        if (typeof is_vendedor === 'boolean') update.is_vendedor = is_vendedor;
        const { perfil_publico } = req.body ?? {};
        if (typeof perfil_publico === 'boolean') update.perfil_publico = perfil_publico;
        const { anuncios_viajam } = req.body ?? {};
        if (typeof anuncios_viajam === 'boolean') update.anuncios_viajam = anuncios_viajam;
        const { entrega_local_valor, envio_correios, retirada_local, entrega_cidades } = req.body ?? {};
        if (entrega_local_valor !== undefined) {
            update.entrega_local_valor = entrega_local_valor === null ? null : Number(entrega_local_valor);
        }
        const { entrega_local_km_valor } = req.body ?? {};
        if (entrega_local_km_valor !== undefined) {
            update.entrega_local_km_valor = entrega_local_km_valor === null ? null : Number(entrega_local_km_valor);
        }
        if (typeof envio_correios === 'boolean') update.envio_correios = envio_correios;
        if (typeof retirada_local === 'boolean') update.retirada_local = retirada_local;
        if (typeof req.body?.despacho_com_seguro === 'boolean') update.despacho_com_seguro = req.body.despacho_com_seguro;
        if (entrega_cidades !== undefined) {
            update.entrega_cidades = Array.isArray(entrega_cidades) ? entrega_cidades : [];
        }
        // D53: dia do repasse (ciclo + dia, validados no serviço).
        const { repasse_ciclo, repasse_dia } = req.body ?? {};
        if (repasse_ciclo !== undefined) update.repasse_ciclo = repasse_ciclo ?? null;
        if (repasse_dia !== undefined) update.repasse_dia = repasse_dia ?? null;

        const grupo = await GrupoService.update(req.params.grupoId, String(req.user.id), update);
        res.status(200).json({ message: 'Grupo atualizado', grupo });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Split de pagamento do grupo — leitura (qualquer membro). */
export const getGrupoComissao = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        res.status(200).json(await GrupoService.getComissao(req.params.grupoId, String(req.user.id)));
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Split de pagamento do grupo — alteração (quem gerencia o perfil). */
export const setGrupoComissao = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const data = await GrupoService.setComissao(
            req.params.grupoId, String(req.user.id), Number(req.body?.percentual_grupo),
            req.body?.repasse_ciclo !== undefined ? { repasse_ciclo: req.body.repasse_ciclo, repasse_dia: req.body.repasse_dia ?? null } : undefined,
        );
        res.status(200).json({ message: 'Comissão do grupo atualizada', ...data });
    } catch (error) {
        handleServiceError(error, res);
    }
};
