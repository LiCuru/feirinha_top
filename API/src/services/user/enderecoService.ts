import { prisma } from '../../prismaClient';
import { NotFoundError, ValidationError } from '../../middleware/errorHandler';
import axios from 'axios';

export interface CreateEnderecoData {
    cep: string;
    complemento?: string;
    nome?: string;
    /** Free-text schedule for the spot ("Sáb, 6h às 12h"). */
    horario?: string;
    created_by: string;
}

export interface EnderecoData {
    id: string;
    cep: string;
    logradouro?: string | null;
    complemento?: string | null;
    bairro?: string | null;
    localidade?: string | null;
    uf?: string | null;
    estado?: string | null;
    regiao?: string | null;
    ibge_code?: string | null;
    nome?: string | null;
    horario?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    created_by: string;
    timestamp: Date;
}

interface ViaCepResponse {
    cep: string;
    logradouro: string;
    complemento: string;
    bairro: string;
    localidade: string;
    uf: string;
    ibge: string;
    gia?: string;
    ddd?: string;
    siafi?: string;
    erro?: boolean;
}

interface BrasilApiResponse {
    cep: string;
    state: string;
    city: string;
    neighborhood: string;
    street: string;
    service: string;
    location: {
        type: string;
        coordinates: {
            longitude: string;
            latitude: string;
        };
    };
}

interface IBGEEstadoResponse {
    id: number;
    sigla: string;
    nome: string;
    regiao: {
        id: number;
        sigla: string;
        nome: string;
    };
}

export class EnderecoService {
    
    /**
     * Normaliza o CEP removendo caracteres especiais
     */
    private normalizeCep(cep: string): string {
        return cep.replace(/\D/g, '');
    }

    /**
     * Valida o formato do CEP
     */
    private validateCep(cep: string): boolean {
        const normalizedCep = this.normalizeCep(cep);
        return /^\d{8}$/.test(normalizedCep);
    }

    /**
     * Busca informações do CEP via ViaCEP API
     */
    private async fetchViaCep(cep: string): Promise<ViaCepResponse | null> {
        try {
            const normalizedCep = this.normalizeCep(cep);
            const response = await axios.get<ViaCepResponse>(
                `https://viacep.com.br/ws/${normalizedCep}/json/`,
                { timeout: 5000 }
            );

            if (response.data.erro) {
                return null;
            }

            return response.data;
        } catch (error) {
            console.error('Error fetching from ViaCEP:', error);
            return null;
        }
    }

    /**
     * Busca coordenadas geográficas via BrasilAPI
     */
    private async fetchBrasilApi(cep: string): Promise<{ latitude: number; longitude: number } | null> {
        try {
            const normalizedCep = this.normalizeCep(cep);
            const response = await axios.get<BrasilApiResponse>(
                `https://brasilapi.com.br/api/cep/v2/${normalizedCep}`,
                { timeout: 5000 }
            );

            const { latitude, longitude } = response.data.location.coordinates;
            return {
                latitude: parseFloat(latitude),
                longitude: parseFloat(longitude)
            };
        } catch (error) {
            console.error('Error fetching from BrasilAPI:', error);
            return null;
        }
    }

    /**
     * Busca informações do estado via IBGE API
     */
    private async fetchEstadoInfo(uf: string): Promise<{ estado: string; regiao: string } | null> {
        try {
            const response = await axios.get<IBGEEstadoResponse[]>(
                'https://servicodados.ibge.gov.br/api/v1/localidades/estados',
                { timeout: 5000 }
            );

            const estadoData = response.data.find(e => e.sigla === uf.toUpperCase());
            
            if (estadoData) {
                return {
                    estado: estadoData.nome,
                    regiao: estadoData.regiao.nome
                };
            }

            return null;
        } catch (error) {
            console.error('Error fetching from IBGE:', error);
            return null;
        }
    }

    /**
     * Fallback para geocodificação usando Nominatim (OpenStreetMap)
     */
    private async geocodeAddress(address: string): Promise<{ latitude: number; longitude: number } | null> {
        try {
            const response = await axios.get(
                'https://nominatim.openstreetmap.org/search',
                {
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
                }
            );

            if (response.data && response.data.length > 0) {
                return {
                    latitude: parseFloat(response.data[0].lat),
                    longitude: parseFloat(response.data[0].lon)
                };
            }

            return null;
        } catch (error) {
            console.error('Error geocoding address:', error);
            return null;
        }
    }

    /**
     * Cria um novo endereço buscando todas as informações disponíveis
     */
    async createEndereco(data: CreateEnderecoData): Promise<EnderecoData> {
        const { cep, complemento, nome, horario, created_by } = data;

        // Validar CEP
        if (!this.validateCep(cep)) {
            throw new ValidationError('CEP inválido. Deve conter 8 dígitos.');
        }

        const normalizedCep = this.normalizeCep(cep);

        // Buscar informações do CEP via ViaCEP
        const viaCepData = await this.fetchViaCep(normalizedCep);
        
        if (!viaCepData) {
            throw new NotFoundError('CEP não encontrado.');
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
        const endereco = await prisma.endereco.create({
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

        return endereco as EnderecoData;
    }

    /**
     * Busca um endereço por ID
     */
    async getEnderecoById(id: string): Promise<EnderecoData> {
        const endereco = await prisma.endereco.findUnique({
            where: { id }
        });

        if (!endereco) {
            throw new NotFoundError('Endereço não encontrado.');
        }

        return endereco as EnderecoData;
    }

    /**
     * Busca endereço por CEP (sem criar)
     */
    async findByCep(cep: string): Promise<EnderecoData | null> {
        if (!this.validateCep(cep)) {
            throw new ValidationError('CEP inválido. Deve conter 8 dígitos.');
        }

        const normalizedCep = this.normalizeCep(cep);

        const endereco = await prisma.endereco.findFirst({
            where: { cep: normalizedCep },
            orderBy: { timestamp: 'desc' }
        });

        return endereco as EnderecoData | null;
    }

    /**
     * Busca ou cria um endereço
     */
    async findOrCreateEndereco(data: CreateEnderecoData): Promise<EnderecoData> {
        const existing = await this.findByCep(data.cep);
        
        if (existing) {
            return existing;
        }

        return this.createEndereco(data);
    }

    /**
     * Atualiza coordenadas de um endereço existente
     */
    async updateCoordinates(id: string): Promise<EnderecoData> {
        const endereco = await this.getEnderecoById(id);

        // Buscar coordenadas via BrasilAPI
        let coordinates = await this.fetchBrasilApi(endereco.cep);

        // Se falhar, tentar geocodificar
        if (!coordinates && endereco.logradouro && endereco.localidade && endereco.uf) {
            const fullAddress = `${endereco.logradouro}, ${endereco.localidade}, ${endereco.uf}, Brasil`;
            coordinates = await this.geocodeAddress(fullAddress);
        }

        if (!coordinates) {
            throw new NotFoundError('Não foi possível obter coordenadas para este endereço.');
        }

        const updated = await prisma.endereco.update({
            where: { id },
            data: {
                latitude: coordinates.latitude,
                longitude: coordinates.longitude
            }
        });

        return updated as EnderecoData;
    }

    /**
     * Lista endereços de um usuário
     */
    async listUsuarioEnderecos(usuarioId: string): Promise<EnderecoData[]> {
        const enderecos = await prisma.endereco.findMany({
            where: {
                usuarioEndereco: {
                    some: {
                        usuario_id: usuarioId
                    }
                }
            },
            orderBy: { timestamp: 'desc' }
        });

        return enderecos as EnderecoData[];
    }

    /**
     * Lista endereços de um grupo
     */
    async listGrupoEnderecos(grupoId: string): Promise<EnderecoData[]> {
        const enderecos = await prisma.endereco.findMany({
            where: {
                grupoEndereco: {
                    some: {
                        grupo_id: grupoId
                    }
                }
            },
            orderBy: { timestamp: 'desc' }
        });

        return enderecos as EnderecoData[];
    }

    /**
     * Vincula endereço a um usuário
     */
    async linkToUsuario(enderecoId: string, usuarioId: string, modifiedBy: string): Promise<void> {
        await prisma.usuarioEndereco.create({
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
    async linkToGrupo(enderecoId: string, grupoId: string, createdBy: string): Promise<void> {
        await prisma.grupoEndereco.create({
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
    async previewCep(cep: string): Promise<Partial<EnderecoData>> {
        if (!this.validateCep(cep)) {
            throw new ValidationError('CEP inválido. Deve conter 8 dígitos.');
        }

        const normalizedCep = this.normalizeCep(cep);
        const viaCepData = await this.fetchViaCep(normalizedCep);

        if (!viaCepData) {
            throw new NotFoundError('CEP não encontrado.');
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
