import { Request, Response } from 'express';
import { PlantaService } from '../services/planta/plantaService';
import { GrupoPessoaService } from '../services/grupo/grupoPessoaService';
import { PlantaNomeService } from '../services/planta/plantaNomeService';
import { PlantaDescricaoService } from '../services/planta/plantaDescricaoService';
import { PlantaImagemService } from '../services/planta/plantaImagemService';
import { handleServiceError } from '../middleware/errorHandler';
import { resolveGrupoContexto } from '../middleware/grupoContexto';
import { ProducaoGrupoService } from '../services/producao/producaoGrupoService';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

// ── Plant CRUD ───────────────────────────────────────────────────────────────

export const createPlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { especie_id, variedade_id, especie_nome_cientifico, nome, descricao, imagem_id, imagem_ids } = req.body ?? {};
        // Lens: creating while in grupo context attaches the planta to the
        // grupo (requires a `producao / gerenciar` grant). O pertencimento vem
        // SÓ do header autorizado — body grupo_id deixava carimbar grupo
        // alheio sem grant nenhum.
        const contextoGrupoId = await resolveGrupoContexto(req, userId, 'producao', 'gerenciar');
        const planta = await PlantaService.create(userId, {
            especie_id: typeof especie_id === 'string' ? especie_id : undefined,
            variedade_id: typeof variedade_id === 'string' ? variedade_id : undefined,
            especie_nome_cientifico: typeof especie_nome_cientifico === 'string' ? especie_nome_cientifico : undefined,
            grupo_id: contextoGrupoId,
            // D42: "de quem é" — só com lente, só pessoa do grupo do header.
            responsavel_pessoa_id: await GrupoPessoaService.resolverResponsavel(contextoGrupoId, req.body?.responsavel_pessoa_id),
            nome,
            descricao: typeof descricao === 'string' ? descricao : null,
            imagem_id: typeof imagem_id === 'string' ? imagem_id : undefined,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : undefined,
        });
        res.status(201).json({ message: 'Planta criada com sucesso', planta });
    } catch (e) { handleServiceError(e, res); }
};

export const listMyPlantas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        // Lens: with an x-grupo-contexto header the same route serves the
        // grupo's plantas (requires an accepted `plantas` grant).
        const grupoId = await resolveGrupoContexto(req, userId, 'producao', 'visualizar');
        res.json(grupoId ? await PlantaService.listForGrupo(grupoId) : await PlantaService.listMine(userId));
    } catch (e) { handleServiceError(e, res); }
};

export const listPublicPlantas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantaService.listPublic(userId));
    } catch (e) { handleServiceError(e, res); }
};

export const getPlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantaService.getById(req.params.plantaId, userId));
    } catch (e) { handleServiceError(e, res); }
};

export const setPlantaPublic = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const isPublic = !!req.body?.public;
        res.json(await PlantaService.setPublic(req.params.plantaId, userId, isPublic));
    } catch (e) { handleServiceError(e, res); }
};

export const setPlantaVisibility = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantaService.setVisibility(req.params.plantaId, userId, req.body?.visibility));
    } catch (e) { handleServiceError(e, res); }
};

export const removePlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await PlantaService.remove(req.params.plantaId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// Soft-deleted plants — the recovery list. Lente: com x-grupo-contexto lista
// as excluídas do grupo (restaurar é gerência, então o grant é `gerenciar`).
export const listDeletedPlantas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const grupoId = await resolveGrupoContexto(req, userId, 'producao', 'gerenciar');
        res.json(await PlantaService.listDeleted(userId, grupoId));
    } catch (e) { handleServiceError(e, res); }
};

// Compartilhar com o grupo: move a planta pessoal (e o histórico dela) para a
// partição do grupo do header — que precisa vir e ser autorizado com
// `producao / gerenciar`. Só quem cadastrou move (regra no serviço).
export const compartilharPlantaComGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const grupoId = await resolveGrupoContexto(req, userId, 'producao', 'gerenciar');
        if (!grupoId) { res.status(400).json({ error: 'Escolha o grupo com que compartilhar' }); return; }
        res.json(await ProducaoGrupoService.compartilhar('planta', req.params.plantaId, userId, grupoId));
    } catch (e) { handleServiceError(e, res); }
};

// Devolver para a conta pessoal de quem cadastrou (caminho inverso, mesmo cascateamento).
export const devolverPlantaDoGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await ProducaoGrupoService.devolver('planta', req.params.plantaId, userId));
    } catch (e) { handleServiceError(e, res); }
};

// Restore a soft-deleted plant back into the owner's listing.
export const restorePlanta = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await PlantaService.restore(req.params.plantaId, userId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

// ── Sub-resources ────────────────────────────────────────────────────────────

/** D42: PUT /plantas/:id/responsavel — troca "de quem é" (lente do grupo dono). */
export const setPlantaResponsavel = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const grupoLente = await resolveGrupoContexto(req, userId, 'producao', 'gerenciar');
        res.json(await PlantaService.setResponsavel(req.params.plantaId, userId, grupoLente, req.body?.responsavel_pessoa_id ?? null));
    } catch (e) { handleServiceError(e, res); }
};

export const updatePlantaNome = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantaNomeService.update(req.params.plantaId, userId, req.body?.nome ?? ''));
    } catch (e) { handleServiceError(e, res); }
};

export const updatePlantaDescricao = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantaDescricaoService.update(req.params.plantaId, userId, req.body?.descricao ?? ''));
    } catch (e) { handleServiceError(e, res); }
};

export const updatePlantaEspecie = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const nomeCientifico = typeof req.body?.especie_nome_cientifico === 'string'
            ? req.body.especie_nome_cientifico
            : '';
        res.json(await PlantaService.setEspecieByName(req.params.plantaId, userId, nomeCientifico));
    } catch (e) { handleServiceError(e, res); }
};

export const updatePlantaVariedade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const raw = req.body?.variedade_id;
        const variedadeId = typeof raw === 'string' ? raw : null;
        res.json(await PlantaService.setVariedade(req.params.plantaId, userId, variedadeId));
    } catch (e) { handleServiceError(e, res); }
};

export const listPlantaImagens = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantaImagemService.list(userId, req.params.plantaId));
    } catch (e) { handleServiceError(e, res); }
};

export const addPlantaImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const { imagem_id, principal } = req.body ?? {};
        const img = await PlantaImagemService.add(userId, req.params.plantaId, imagem_id, !!principal);
        res.status(201).json(img);
    } catch (e) { handleServiceError(e, res); }
};

export const setPlantaImagemPrincipal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await PlantaImagemService.setPrincipal(userId, req.params.plantaId, req.params.plantaImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};

export const removePlantaImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await PlantaImagemService.remove(userId, req.params.plantaId, req.params.plantaImagemId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};
