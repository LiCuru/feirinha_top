"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EnderecoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const axios_1 = __importDefault(require("axios"));
class EnderecoService {
    /**
     * Normaliza o CEP removendo caracteres especiais
     */
    normalizeCep(cep) {
        return cep.replace(/\D/g, '');
    }
    /**
     * Valida o formato do CEP
     */
    validateCep(cep) {
        const normalizedCep = this.normalizeCep(cep);
        return /^\d{8}$/.test(normalizedCep);
    }
    /**
     * Busca informações do CEP via ViaCEP API
     */
    async fetchViaCep(cep) {
        try {
            const normalizedCep = this.normalizeCep(cep);
            const response = await axios_1.default.get(`https://viacep.com.br/ws/${normalizedCep}/json/`, { timeout: 5000 });
            if (response.data.erro) {
                return null;
            }
            return response.data;
        }
        catch (error) {
            console.error('Error fetching from ViaCEP:', error);
            return null;
        }
    }
    /**
     * Busca coordenadas geográficas via BrasilAPI
     */
    async fetchBrasilApi(cep) {
        try {
            const normalizedCep = this.normalizeCep(cep);
            const response = await axios_1.default.get(`https://brasilapi.com.br/api/cep/v2/${normalizedCep}`, { timeout: 5000 });
            const { latitude, longitude } = response.data.location.coordinates;
            return {
                latitude: parseFloat(latitude),
                longitude: parseFloat(longitude)
            };
        }
        catch (error) {
            console.error('Error fetching from BrasilAPI:', error);
            return null;
        }
    }
    /**
     * Busca informações do estado via IBGE API
     */
    async fetchEstadoInfo(uf) {
        try {
            const response = await axios_1.default.get('https://servicodados.ibge.gov.br/api/v1/localidades/estados', { timeout: 5000 });
            const estadoData = response.data.find(e => e.sigla === uf.toUpperCase());
            if (estadoData) {
                return {
                    estado: estadoData.nome,
                    regiao: estadoData.regiao.nome
                };
            }
            return null;
        }
        catch (error) {
            console.error('Error fetching from IBGE:', error);
            return null;
        }
    }
    /**
     * Fallback para geocodificação usando Nominatim (OpenStreetMap)
     */
    async geocodeAddress(address) {
        try {
            const response = await axios_1.default.get('https://nominatim.openstreetmap.org/search', {
                params: {
                    q: address,
                    format: 'json',
                    limit: 1,
                    countrycodes: 'br'
                },
                headers: {
                    'User-Agent': 'FeirinhaDaEsquina/1.0'
                },
                timeout: 5000
            });
            if (response.data && response.data.length > 0) {
                return {
                    latitude: parseFloat(response.data[0].lat),
                    longitude: parseFloat(response.data[0].lon)
                };
            }
            return null;
        }
        catch (error) {
            console.error('Error geocoding address:', error);
            return null;
        }
    }
    /**
     * Cria um novo endereço buscando todas as informações disponíveis
     */
    async createEndereco(data) {
        const { cep, complemento, nome, horario, created_by } = data;
        // Validar CEP
        if (!this.validateCep(cep)) {
            throw new errorHandler_1.ValidationError('CEP inválido. Deve conter 8 dígitos.');
        }
        const normalizedCep = this.normalizeCep(cep);
        // Buscar informações do CEP via ViaCEP
        const viaCepData = await this.fetchViaCep(normalizedCep);
        if (!viaCepData) {
            throw new errorHandler_1.NotFoundError('CEP não encontrado.');
        }
        // Buscar coordenadas via BrasilAPI
        let coordinates = await this.fetchBrasilApi(normalizedCep);
        // Se BrasilAPI falhar, tentar geocodificar o endereço
        if (!coordinates && viaCepData.logradouro && viaCepData.localidade && viaCepData.uf) {
            const fullAddress = `${viaCepData.logradouro}, ${viaCepData.localidade}, ${viaCepData.uf}, Brasil`;
            coordinates = await this.geocodeAddress(fullAddress);
        }
        // Buscar informações do estado via IBGE
        const estadoInfo = viaCepData.uf ? await this.fetchEstadoInfo(viaCepData.uf) : null;
        // Criar endereço no banco de dados
        const endereco = await prismaClient_1.prisma.endereco.create({
            data: {
                cep: normalizedCep,
                logradouro: viaCepData.logradouro || null,
                complemento: complemento || viaCepData.complemento || null,
                bairro: viaCepData.bairro || null,
                localidade: viaCepData.localidade || null,
                uf: viaCepData.uf || null,
                estado: estadoInfo?.estado || null,
                regiao: estadoInfo?.regiao || null,
                ibge_code: viaCepData.ibge || null,
                nome: nome || null,
                horario: horario || null,
                latitude: coordinates?.latitude || null,
                longitude: coordinates?.longitude || null,
                created_by: created_by
            }
        });
        return endereco;
    }
    /**
     * Busca um endereço por ID
     */
    async getEnderecoById(id) {
        const endereco = await prismaClient_1.prisma.endereco.findUnique({
            where: { id }
        });
        if (!endereco) {
            throw new errorHandler_1.NotFoundError('Endereço não encontrado.');
        }
        return endereco;
    }
    /**
     * Busca endereço por CEP (sem criar)
     */
    async findByCep(cep) {
        if (!this.validateCep(cep)) {
            throw new errorHandler_1.ValidationError('CEP inválido. Deve conter 8 dígitos.');
        }
        const normalizedCep = this.normalizeCep(cep);
        const endereco = await prismaClient_1.prisma.endereco.findFirst({
            where: { cep: normalizedCep },
            orderBy: { timestamp: 'desc' }
        });
        return endereco;
    }
    /**
     * Busca ou cria um endereço
     */
    async findOrCreateEndereco(data) {
        const existing = await this.findByCep(data.cep);
        if (existing) {
            return existing;
        }
        return this.createEndereco(data);
    }
    /**
     * Atualiza coordenadas de um endereço existente
     */
    async updateCoordinates(id) {
        const endereco = await this.getEnderecoById(id);
        // Buscar coordenadas via BrasilAPI
        let coordinates = await this.fetchBrasilApi(endereco.cep);
        // Se falhar, tentar geocodificar
        if (!coordinates && endereco.logradouro && endereco.localidade && endereco.uf) {
            const fullAddress = `${endereco.logradouro}, ${endereco.localidade}, ${endereco.uf}, Brasil`;
            coordinates = await this.geocodeAddress(fullAddress);
        }
        if (!coordinates) {
            throw new errorHandler_1.NotFoundError('Não foi possível obter coordenadas para este endereço.');
        }
        const updated = await prismaClient_1.prisma.endereco.update({
            where: { id },
            data: {
                latitude: coordinates.latitude,
                longitude: coordinates.longitude
            }
        });
        return updated;
    }
    /**
     * Lista endereços de um usuário
     */
    async listUsuarioEnderecos(usuarioId) {
        const enderecos = await prismaClient_1.prisma.endereco.findMany({
            where: {
                usuarioEndereco: {
                    some: {
                        usuario_id: usuarioId
                    }
                }
            },
            orderBy: { timestamp: 'desc' }
        });
        return enderecos;
    }
    /**
     * Lista endereços de um grupo
     */
    async listGrupoEnderecos(grupoId) {
        const enderecos = await prismaClient_1.prisma.endereco.findMany({
            where: {
                grupoEndereco: {
                    some: {
                        grupo_id: grupoId
                    }
                }
            },
            orderBy: { timestamp: 'desc' }
        });
        return enderecos;
    }
    /**
     * Vincula endereço a um usuário
     */
    async linkToUsuario(enderecoId, usuarioId, modifiedBy) {
        await prismaClient_1.prisma.usuarioEndereco.create({
            data: {
                endereco_id: enderecoId,
                usuario_id: usuarioId,
                modified_by: modifiedBy,
                modification_type: 'CREATE'
            }
        });
    }
    /**
     * Vincula endereço a um grupo. The link row is `deleted: false` by default;
     * GrupoEnderecoService.remove flips it to `true` when the address is later
     * unlinked. Parameter is `createdBy` (renamed from `modifiedBy`) to match
     * the new column name.
     */
    async linkToGrupo(enderecoId, grupoId, createdBy) {
        await prismaClient_1.prisma.grupoEndereco.create({
            data: {
                endereco_id: enderecoId,
                grupo_id: grupoId,
                created_by: createdBy,
            }
        });
    }
    /**
     * Busca informações de CEP (preview sem salvar)
     */
    async previewCep(cep) {
        if (!this.validateCep(cep)) {
            throw new errorHandler_1.ValidationError('CEP inválido. Deve conter 8 dígitos.');
        }
        const normalizedCep = this.normalizeCep(cep);
        const viaCepData = await this.fetchViaCep(normalizedCep);
        if (!viaCepData) {
            throw new errorHandler_1.NotFoundError('CEP não encontrado.');
        }
        const coordinates = await this.fetchBrasilApi(normalizedCep);
        const estadoInfo = viaCepData.uf ? await this.fetchEstadoInfo(viaCepData.uf) : null;
        return {
            cep: normalizedCep,
            logradouro: viaCepData.logradouro || null,
            bairro: viaCepData.bairro || null,
            localidade: viaCepData.localidade || null,
            uf: viaCepData.uf || null,
            estado: estadoInfo?.estado || null,
            regiao: estadoInfo?.regiao || null,
            ibge_code: viaCepData.ibge || null,
            latitude: coordinates?.latitude || null,
            longitude: coordinates?.longitude || null
        };
    }
}
exports.EnderecoService = EnderecoService;
//# sourceMappingURL=enderecoService.js.map