// Frontend Character Whitelists (matching backend)
export const NOME_WHITELIST = /^[a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'-]*$/; // Letters, numbers, spaces, apostrophes, hyphens
export const POST_NOME_WHITELIST = /^[a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'-.()&]*$/; // Letters, numbers, spaces, common punctuation
export const PRECO_WHITELIST = /^[0-9]*[,.]?[0-9]*$/; // Numbers with optional decimal (comma or dot)

// Input sanitization functions
export const sanitizeName = (input: string): string => {
    if (!input) return '';
    // Remove any character that's not in the whitelist
    return input.replace(/[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ\s'-]/g, '').trim();
};

export const sanitizePostName = (input: string): string => {
    if (!input) return '';
    // Remove any character that's not in the whitelist
    return input.replace(/[^a-zA-ZÀ-ÿŀ-ſƀ-ɏ0-9\s'-.()&]/g, '').trim();
};

export const sanitizePrice = (input: string): string => {
    if (!input) return '';
    // Remove any character that's not a number, comma, or dot
    let cleaned = input.replace(/[^0-9,.]/g, '');
    
    // Ensure only one decimal separator
    const commaCount = (cleaned.match(/,/g) || []).length;
    const dotCount = (cleaned.match(/\./g) || []).length;
    
    if (commaCount + dotCount > 1) {
        // Keep only the first decimal separator
        const firstDecimal = cleaned.search(/[,.]/);
        if (firstDecimal !== -1) {
            const beforeDecimal = cleaned.substring(0, firstDecimal + 1);
            const afterDecimal = cleaned.substring(firstDecimal + 1).replace(/[,.]/g, '');
            cleaned = beforeDecimal + afterDecimal;
        }
    }
    
    return cleaned;
};

// Validation functions
export const validateName = (name: string): { isValid: boolean; message: string } => {
    if (!name.trim()) {
        return { isValid: false, message: 'Nome é obrigatório' };
    }
    
    if (name.length < 2) {
        return { isValid: false, message: 'Nome deve ter pelo menos 2 caracteres' };
    }
    
    if (name.length > 100) {
        return { isValid: false, message: 'Nome deve ter no máximo 100 caracteres' };
    }
    
    if (!NOME_WHITELIST.test(name)) {
        return { isValid: false, message: 'Nome deve conter apenas letras, números, espaços, hífens e apostrofes' };
    }
    
    return { isValid: true, message: '' };
};

export const validatePostName = (name: string): { isValid: boolean; message: string } => {
    if (!name.trim()) {
        return { isValid: false, message: 'Nome do post é obrigatório' };
    }
    
    if (name.length < 2) {
        return { isValid: false, message: 'Nome do post deve ter pelo menos 2 caracteres' };
    }
    
    if (name.length > 200) {
        return { isValid: false, message: 'Nome do post deve ter no máximo 200 caracteres' };
    }
    
    if (!POST_NOME_WHITELIST.test(name)) {
        return { isValid: false, message: 'Nome do post deve conter apenas letras, números, espaços e caracteres: \'-().&' };
    }
    
    return { isValid: true, message: '' };
};

export const validatePrice = (price: string): { isValid: boolean; message: string } => {
    if (!price.trim()) {
        return { isValid: false, message: 'Preço é obrigatório' };
    }
    
    if (!PRECO_WHITELIST.test(price)) {
        return { isValid: false, message: 'Preço deve conter apenas números e vírgula ou ponto para decimais (ex: 123,45)' };
    }
    
    // Convert to number for validation
    const numericValue = parseFloat(price.replace(',', '.'));
    
    if (isNaN(numericValue)) {
        return { isValid: false, message: 'Preço deve ser um número válido' };
    }
    
    if (numericValue <= 0) {
        return { isValid: false, message: 'Preço deve ser um valor positivo' };
    }
    
    if (numericValue >= 1000000) {
        return { isValid: false, message: 'Preço deve ser menor que 1.000.000,00' };
    }
    
    return { isValid: true, message: '' };
};
