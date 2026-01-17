import { PrismaClient } from '@prisma/client';
import axios from 'axios';

const prisma = new PrismaClient();

interface ViaCepResponse {
    cep: string;
    logradouro: string;
    complemento: string;
    bairro: string;
    localidade: string;
    uf: string;
    estado: string;
    regiao: string;
    ibge: string;
    gia: string;
    ddd: string;
    siafi: string;
    erro?: boolean; // ViaCEP returns this field when CEP is not found
}

interface CepServiceParams {
    cep: string;
    created_by: number;
}

interface CepServiceResult {
    success: boolean;
    data?: any;
    error?: string;
    alreadyExists?: boolean;
}

/**
 * Adds a CEP to the database if it doesn't already exist.
 * Fetches address information from ViaCEP API and stores it in the cep table.
 * 
 * @param params Object containing cep and created_by
 * @returns Promise<CepServiceResult> - Result object with success status and data/error
 */
export async function addCepIfNotExists(params: CepServiceParams): Promise<CepServiceResult> {
    const { cep, created_by } = params;

    try {
        // Clean the CEP string (remove any non-numeric characters)
        const cleanCep = cep.replace(/\D/g, '');
        
        // Validate CEP format (8 digits)
        if (cleanCep.length !== 8) {
            return {
                success: false,
                error: 'CEP deve conter exatamente 8 dígitos'
            };
        }

        // Check if CEP already exists in database
        const existingCep = await prisma.cep.findFirst({
            where: {
                cep: cleanCep
            }
        });

        if (existingCep) {
            return {
                success: true,
                data: existingCep,
                alreadyExists: true
            };
        }

        // Fetch CEP data from ViaCEP API
        const viaCepUrl = `https://viacep.com.br/ws/${cleanCep}/json/`;
        
        let viaCepResponse: ViaCepResponse;
        try {
            const response = await axios.get(viaCepUrl, {
                timeout: 10000, // 10 second timeout
                headers: {
                    'User-Agent': 'ECDE-API/1.0'
                }
            });
            viaCepResponse = response.data;
        } catch (apiError) {
            console.error('ViaCEP API Error:', apiError);
            return {
                success: false,
                error: 'Erro ao consultar CEP na API ViaCEP'
            };
        }

        // Check if ViaCEP returned an error (CEP not found)
        if (viaCepResponse.erro || !viaCepResponse.cep) {
            return {
                success: false,
                error: 'CEP não encontrado'
            };
        }

        // Map estado name based on UF (ViaCEP doesn't always provide estado)
        const estadoMap: { [key: string]: string } = {
            'AC': 'Acre', 'AL': 'Alagoas', 'AP': 'Amapá', 'AM': 'Amazonas',
            'BA': 'Bahia', 'CE': 'Ceará', 'DF': 'Distrito Federal', 'ES': 'Espírito Santo',
            'GO': 'Goiás', 'MA': 'Maranhão', 'MT': 'Mato Grosso', 'MS': 'Mato Grosso do Sul',
            'MG': 'Minas Gerais', 'PA': 'Pará', 'PB': 'Paraíba', 'PR': 'Paraná',
            'PE': 'Pernambuco', 'PI': 'Piauí', 'RJ': 'Rio de Janeiro', 'RN': 'Rio Grande do Norte',
            'RS': 'Rio Grande do Sul', 'RO': 'Rondônia', 'RR': 'Roraima', 'SC': 'Santa Catarina',
            'SP': 'São Paulo', 'SE': 'Sergipe', 'TO': 'Tocantins'
        };

        // Map região based on UF (ViaCEP doesn't always provide regiao)
        const regiaoMap: { [key: string]: string } = {
            'AC': 'Norte', 'AL': 'Nordeste', 'AP': 'Norte', 'AM': 'Norte',
            'BA': 'Nordeste', 'CE': 'Nordeste', 'DF': 'Centro-Oeste', 'ES': 'Sudeste',
            'GO': 'Centro-Oeste', 'MA': 'Nordeste', 'MT': 'Centro-Oeste', 'MS': 'Centro-Oeste',
            'MG': 'Sudeste', 'PA': 'Norte', 'PB': 'Nordeste', 'PR': 'Sul',
            'PE': 'Nordeste', 'PI': 'Nordeste', 'RJ': 'Sudeste', 'RN': 'Nordeste',
            'RS': 'Sul', 'RO': 'Norte', 'RR': 'Norte', 'SC': 'Sul',
            'SP': 'Sudeste', 'SE': 'Nordeste', 'TO': 'Norte'
        };

        // Insert CEP data into database
        const newCep = await prisma.cep.create({
            data: {
                cep: cleanCep,
                logradouro: viaCepResponse.logradouro || null,
                bairro: viaCepResponse.bairro || null,
                localidade: viaCepResponse.localidade || null,
                uf: viaCepResponse.uf || null,
                estado: viaCepResponse.estado || estadoMap[viaCepResponse.uf] || null,
                regiao: viaCepResponse.regiao || regiaoMap[viaCepResponse.uf] || null,
                ibge_code: viaCepResponse.ibge || null,
                created_by,
                timestamp: new Date()
            }
        });

        return {
            success: true,
            data: newCep,
            alreadyExists: false
        };

    } catch (error) {
        console.error('CEP Service Error:', error);
        return {
            success: false,
            error: 'Erro interno do servidor ao processar CEP'
        };
    }
}

/**
 * Get CEP information by CEP string
 * @param cep CEP string to search for
 * @returns Promise<any> - CEP record or null if not found
 */
export async function getCepByCep(cep: string) {
    try {
        const cleanCep = cep.replace(/\D/g, '');
        return await prisma.cep.findFirst({
            where: {
                cep: cleanCep
            }
        });
    } catch (error) {
        console.error('Get CEP Error:', error);
        return null;
    }
}

/**
 * Get all CEPs for a user
 * @param usuarioId User ID to get CEPs for
 * @returns Promise<any[]> - Array of CEP records
 */
export async function getCepsByUsuario(usuarioId: number) {
    try {
        return await prisma.cep.findMany({
            where: {
                created_by: usuarioId
            },
            orderBy: {
                timestamp: 'desc'
            }
        });
    } catch (error) {
        console.error('Get CEPs by Usuario Error:', error);
        return [];
    }
}

export { CepServiceParams, CepServiceResult, ViaCepResponse };