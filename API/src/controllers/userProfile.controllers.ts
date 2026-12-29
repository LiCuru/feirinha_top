import { Request, Response } from 'express';
import { estaConfirmada } from '../services/security/confirmacaoEmDuasEtapas';
import { doisFatoresExigidos } from '../middleware/doisFatoresParaAlterar';
import { UserProfileService } from '../services/user/userProfileService';
import { CpfCorrecaoService } from '../services/user/cpfCorrecaoService';
import { getClientIP } from '../utils/getClientIP';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

export const getFullProfile = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const data = await UserProfileService.getFullProfile(String(req.user.id));
        res.status(200).json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const updateNome = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { nome } = req.body;
        if (typeof nome !== 'string') {
            res.status(400).json({ error: 'Nome é obrigatório' });
            return;
        }
        const result = await UserProfileService.updateNome(String(req.user.id), nome);
        res.status(200).json({ message: 'Nome atualizado com sucesso', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const updateBio = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { bio } = req.body;
        if (typeof bio !== 'string') {
            res.status(400).json({ error: 'Bio é obrigatória' });
            return;
        }
        const result = await UserProfileService.updateBio(String(req.user.id), bio);
        res.status(200).json({ message: 'Bio atualizada com sucesso', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const updateSlug = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { slug } = req.body;
        if (typeof slug !== 'string') {
            res.status(400).json({ error: 'Slug é obrigatório' });
            return;
        }
        const result = await UserProfileService.updateSlug(String(req.user.id), slug);
        res.status(200).json({ message: 'Slug atualizado com sucesso', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const updateHorarios = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const result = await UserProfileService.updateHorarios(String(req.user.id), req.body ?? {});
        res.status(200).json({ message: 'Horários atualizados com sucesso', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Configuração de entrega do vendedor: taxa local fixa + opt-in Correios. */
export const updateEntrega = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const result = await UserProfileService.updateEntrega(String(req.user.id), req.body ?? {});
        res.status(200).json({ message: 'Configuração de entrega atualizada', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Dados de recebimento do vendedor: CPF + chave Pix. */
export const updateRecebimento = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        // `senhaConfirmada` nunca vem do corpo: é o que a sessão confirmou (D167).
        const result = await UserProfileService.updateRecebimento(String(req.user.id), {
            ...(req.body ?? {}),
            senhaConfirmada: doisFatoresExigidos() && estaConfirmada(req.sessionId, String(req.user.id), { senha: true }),
        });
        res.status(200).json({ message: 'Dados de recebimento atualizados', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const setAvatar = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const { imagem_id } = req.body;
        if (typeof imagem_id !== 'string') {
            res.status(400).json({ error: 'imagem_id é obrigatório' });
            return;
        }
        const result = await UserProfileService.setAvatar(String(req.user.id), imagem_id);
        res.status(200).json({ message: 'Foto de perfil atualizada', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

// D106 — correção de CPF de quem vende. A pessoa vê a situação, pede e pode
// desistir; a moderação (grant moderacao/gerenciar) lista, aprova e recusa.
export const getCpfCorrecao = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        res.json(await CpfCorrecaoService.situacao(String(req.user.id)));
    } catch (error) { handleServiceError(error, res); }
};

export const pedirCpfCorrecao = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        res.status(201).json(await CpfCorrecaoService.pedir(String(req.user.id), req.body?.cpf, req.body?.motivo ?? null));
    } catch (error) { handleServiceError(error, res); }
};

export const cancelarCpfCorrecao = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        res.json(await CpfCorrecaoService.cancelar(String(req.user.id)));
    } catch (error) { handleServiceError(error, res); }
};

export const listarCpfCorrecoes = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        const status = typeof req.query.status === 'string' ? req.query.status : null;
        res.json(await CpfCorrecaoService.listar({ status }));
    } catch (error) { handleServiceError(error, res); }
};

export const aprovarCpfCorrecao = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        res.json(await CpfCorrecaoService.aprovar(req.params.correcaoId, String(req.user.id), getClientIP(req) ?? null));
    } catch (error) { handleServiceError(error, res); }
};

export const recusarCpfCorrecao = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return; }
        res.json(await CpfCorrecaoService.recusar(req.params.correcaoId, String(req.user.id), req.body?.motivo ?? ''));
    } catch (error) { handleServiceError(error, res); }
};
