import { Request, Response } from 'express';
import { handleServiceError } from '../middleware/errorHandler';
import { GrupoNomeService } from '../services/grupo/grupoNomeService';
import { GrupoEnderecoService } from '../services/grupo/grupoEnderecoService';
import { GrupoSocialProfileService } from '../services/grupo/grupoSocialProfileService';
import { GrupoWhatsappService } from '../services/grupo/grupoWhatsappService';
import { GrupoImagemService } from '../services/grupo/grupoImagemService';
import '../middleware/sessionAuth';

function userId(req: Request): string {
    return String(req.user!.id);
}

function authed(req: Request, res: Response): boolean {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return false;
    }
    return true;
}

// ── Nome ──────────────────────────────────────────────────────────────────
export const updateGrupoNome = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const { nome } = req.body ?? {};
        if (typeof nome !== 'string') {
            res.status(400).json({ error: 'Nome é obrigatório' });
            return;
        }
        const result = await GrupoNomeService.update(req.params.grupoId, userId(req), nome);
        res.status(200).json({ message: 'Nome atualizado', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

// ── Endereços ─────────────────────────────────────────────────────────────
export const previewGrupoCep = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const { cep } = req.body ?? {};
        if (typeof cep !== 'string') {
            res.status(400).json({ error: 'CEP é obrigatório' });
            return;
        }
        const result = await GrupoEnderecoService.previewCep(userId(req), req.params.grupoId, cep);
        res.status(200).json(result);
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const listGrupoEnderecos = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const data = await GrupoEnderecoService.list(userId(req), req.params.grupoId);
        res.status(200).json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const addGrupoEndereco = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const { cep, complemento, nome, publico, horario } = req.body ?? {};
        if (typeof cep !== 'string') {
            res.status(400).json({ error: 'CEP é obrigatório' });
            return;
        }
        const endereco = await GrupoEnderecoService.add(
            userId(req),
            req.params.grupoId,
            cep,
            typeof complemento === 'string' && complemento.trim() ? complemento.trim() : undefined,
            typeof nome === 'string' && nome.trim() ? nome.trim() : undefined,
            publico === true,
            typeof horario === 'string' && horario.trim() ? horario.trim() : undefined,
        );
        res.status(201).json({ message: 'Endereço adicionado', endereco });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Mark ONE address as the identity header's display address. */
export const setGrupoEnderecoPrincipal = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        await GrupoEnderecoService.setPrincipal(userId(req), req.params.grupoId, req.params.enderecoId);
        res.status(200).json({ message: 'Endereço principal atualizado' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const removeGrupoEndereco = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        await GrupoEnderecoService.remove(userId(req), req.params.grupoId, req.params.enderecoId);
        res.status(200).json({ message: 'Endereço removido' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

// ── Redes sociais ─────────────────────────────────────────────────────────
export const listGrupoSocials = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const data = await GrupoSocialProfileService.list(userId(req), req.params.grupoId);
        res.status(200).json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const addGrupoSocial = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const { social_profile } = req.body ?? {};
        if (typeof social_profile !== 'string') {
            res.status(400).json({ error: 'social_profile é obrigatório' });
            return;
        }
        const result = await GrupoSocialProfileService.add(userId(req), req.params.grupoId, social_profile, req.body?.publico === true);
        res.status(201).json({ message: 'Rede social adicionada', social_profile: result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const removeGrupoSocial = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        await GrupoSocialProfileService.remove(userId(req), req.params.grupoId, req.params.socialProfileId);
        res.status(200).json({ message: 'Rede social removida' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

// ── WhatsApp ──────────────────────────────────────────────────────────────
export const listGrupoWhatsapps = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const data = await GrupoWhatsappService.list(userId(req), req.params.grupoId);
        res.status(200).json(data);
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const addGrupoWhatsapp = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const { whatsapp_number } = req.body ?? {};
        if (typeof whatsapp_number !== 'string') {
            res.status(400).json({ error: 'whatsapp_number é obrigatório' });
            return;
        }
        const result = await GrupoWhatsappService.add(userId(req), req.params.grupoId, whatsapp_number, req.body?.publico === true);
        res.status(201).json({ message: 'WhatsApp adicionado', whatsapp: result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const removeGrupoWhatsapp = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        await GrupoWhatsappService.remove(userId(req), req.params.grupoId, req.params.whatsappId);
        res.status(200).json({ message: 'WhatsApp removido' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

// ── Logo (imagem) ─────────────────────────────────────────────────────────
export const setGrupoLogo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const { imagem_id } = req.body ?? {};
        if (typeof imagem_id !== 'string') {
            res.status(400).json({ error: 'imagem_id é obrigatório' });
            return;
        }
        const result = await GrupoImagemService.setLogo(userId(req), req.params.grupoId, imagem_id);
        res.status(200).json({ message: 'Logo atualizado', ...result });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const getGrupoLogo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        const url = await GrupoImagemService.getLogoUrl(userId(req), req.params.grupoId);
        res.status(200).json({ logo_url: url });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const clearGrupoLogo = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        await GrupoImagemService.clearLogo(userId(req), req.params.grupoId);
        res.status(200).json({ message: 'Logo removido' });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Torna o contato do grupo público ou privado (2026-11-27). */
export const setGrupoWhatsappPublico = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        await GrupoWhatsappService.setPublico(userId(req), req.params.grupoId, req.params.whatsappId, req.body?.publico === true);
        res.status(200).json({ message: 'Visibilidade atualizada', publico: req.body?.publico === true });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Torna o contato do grupo público ou privado (2026-11-27). */
export const setGrupoSocialPublico = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        await GrupoSocialProfileService.setPublico(userId(req), req.params.grupoId, req.params.socialProfileId, req.body?.publico === true);
        res.status(200).json({ message: 'Visibilidade atualizada', publico: req.body?.publico === true });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Torna o contato do grupo público ou privado (2026-11-27). */
export const setGrupoEnderecoPublico = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!authed(req, res)) return;
        await GrupoEnderecoService.setPublico(userId(req), req.params.grupoId, req.params.enderecoId, req.body?.publico === true);
        res.status(200).json({ message: 'Visibilidade atualizada', publico: req.body?.publico === true });
    } catch (error) {
        handleServiceError(error, res);
    }
};

