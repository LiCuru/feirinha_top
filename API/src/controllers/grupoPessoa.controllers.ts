import { Request, Response } from 'express';
import { handleServiceError } from '../middleware/errorHandler';
import { GrupoPessoaService } from '../services/grupo/grupoPessoaService';
import '../middleware/sessionAuth';

// Pessoas do grupo (D42): quem produz/vende pelo grupo, com ou sem conta.
function authed(req: Request, res: Response): boolean {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return false;
    }
    return true;
}

export const listGrupoPessoas = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json(await GrupoPessoaService.listar(req.params.grupoId, req.user!.id));
    } catch (error) { handleServiceError(error, res); }
};

export const createGrupoPessoa = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const pessoa = await GrupoPessoaService.criar(req.params.grupoId, req.user!.id, req.body ?? {});
        res.status(201).json({ message: 'Pessoa adicionada ao grupo', pessoa });
    } catch (error) { handleServiceError(error, res); }
};

export const updateGrupoPessoa = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const pessoa = await GrupoPessoaService.atualizar(req.params.grupoId, req.user!.id, req.params.pessoaId, req.body ?? {});
        res.json({ message: 'Pessoa atualizada', pessoa });
    } catch (error) { handleServiceError(error, res); }
};

export const deleteGrupoPessoa = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json(await GrupoPessoaService.remover(req.params.grupoId, req.user!.id, req.params.pessoaId));
    } catch (error) { handleServiceError(error, res); }
};

export const vincularGrupoPessoa = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const pessoa = await GrupoPessoaService.vincular(req.params.grupoId, req.user!.id, req.params.pessoaId, req.body.usuario_id);
        res.json({ message: 'Conta vinculada à pessoa', pessoa });
    } catch (error) { handleServiceError(error, res); }
};

export const desvincularGrupoPessoa = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const pessoa = await GrupoPessoaService.desvincular(req.params.grupoId, req.user!.id, req.params.pessoaId);
        res.json({ message: 'Conta desvinculada da pessoa', pessoa });
    } catch (error) { handleServiceError(error, res); }
};

/** Histórico da chave Pix da pessoa (auditoria): quem registrou cada chave e quando. */
export const listGrupoPessoaPixHistorico = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json(await GrupoPessoaService.pixHistorico(req.params.grupoId, req.user!.id, req.params.pessoaId));
    } catch (error) { handleServiceError(error, res); }
};

/** Anúncios excluídos do grupo (auditoria) — ex.: os que caíram com uma pessoa removida. */
export const listGrupoAnunciosExcluidos = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        res.json(await GrupoPessoaService.listarAnunciosExcluidos(req.params.grupoId, req.user!.id));
    } catch (error) { handleServiceError(error, res); }
};
