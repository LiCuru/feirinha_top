"use strict";
// src/services/content/contentModerationService.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.containsForbiddenContent = containsForbiddenContent;
exports.findForbiddenWords = findForbiddenWords;
exports.moderateContent = moderateContent;
exports.moderatePostName = moderatePostName;
exports.moderatePostDescription = moderatePostDescription;
/**
 * Content Moderation Service
 *
 * Filters and detects inappropriate content in user-generated text.
 * Handles variations like leet speak (a->4, e->3, i->1, o->0) and
 * special character substitutions.
 */
// Forbidden words list
const FORBIDDEN_WORDS = [
    'viado',
    'vagabundo',
    'vagabunda',
    'puta',
    'bolsonaro',
    'ladrão',
    'luladrão',
    'bandido',
    'vtnc',
    'matar',
    'cachaceiro',
    'morto',
    'piramide',
    'viadinho',
    'rifa',
    'vaquinha'
];
/**
 * Character substitution map for leet speak and variations
 */
const CHAR_SUBSTITUTIONS = {
    'a': ['a', '4', '@', 'á', 'à', 'â', 'ã', 'ä'],
    'e': ['e', '3', '€', 'é', 'è', 'ê', 'ë'],
    'i': ['i', '1', '!', '|', 'í', 'ì', 'î', 'ï'],
    'o': ['o', '0', 'ó', 'ò', 'ô', 'õ', 'ö'],
    'u': ['u', 'ú', 'ù', 'û', 'ü'],
    's': ['s', '5', '$'],
    't': ['t', '7', '+'],
    'l': ['l', '1', '|'],
    'b': ['b', '8'],
    'g': ['g', '9'],
    'c': ['c', '(', 'ç']
};
/**
 * Normalize text by removing special characters, converting to lowercase,
 * and removing extra spaces
 */
function normalizeText(text) {
    return text
        .toLowerCase()
        .normalize('NFD') // Decompose accented characters
        .replace(/[\u0300-\u036f]/g, '') // Remove diacritical marks
        .replace(/[^a-z0-9\s]/g, '') // Remove special chars except spaces and alphanumeric
        .replace(/\s+/g, ' ') // Normalize spaces
        .trim();
}
/**
 * Generate regex pattern for a word that matches all possible variations
 * including leet speak and character substitutions
 */
function generateVariationsRegex(word) {
    // Normalize the word first to handle accents consistently
    const normalizedWord = word
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    const pattern = normalizedWord
        .split('')
        .map(char => {
        const variations = CHAR_SUBSTITUTIONS[char];
        if (variations) {
            // Create character class with all variations
            return `[${variations.join('')}]`;
        }
        return char;
    })
        .join('\\s*'); // Allow optional whitespace between characters to catch "v i a d o"
    // Word boundaries with optional special characters around
    return new RegExp(`(?:^|\\s|[^a-z0-9])(${pattern})(?:$|\\s|[^a-z0-9])`, 'i');
}
/**
 * Check if text contains any forbidden words or their variations
 */
function containsForbiddenContent(text) {
    if (!text || typeof text !== 'string') {
        return false;
    }
    // Normalize the text
    const normalized = normalizeText(text);
    // Also check the original text (for cases where normalization might remove too much)
    const original = text.toLowerCase();
    // Check each forbidden word
    for (const forbiddenWord of FORBIDDEN_WORDS) {
        const regex = generateVariationsRegex(forbiddenWord);
        // Check both normalized and original text
        if (regex.test(normalized) || regex.test(original)) {
            return true;
        }
        // Additional check: remove all spaces and special chars for obfuscated versions
        const condensed = normalized.replace(/\s/g, '');
        const condensedWord = forbiddenWord.replace(/\s/g, '');
        const condensedRegex = generateVariationsRegex(condensedWord);
        if (condensedRegex.test(condensed)) {
            return true;
        }
    }
    return false;
}
/**
 * Find all forbidden words in the text (for logging/debugging)
 */
function findForbiddenWords(text) {
    if (!text || typeof text !== 'string') {
        return [];
    }
    const found = [];
    const normalized = normalizeText(text);
    const original = text.toLowerCase();
    for (const forbiddenWord of FORBIDDEN_WORDS) {
        const regex = generateVariationsRegex(forbiddenWord);
        if (regex.test(normalized) || regex.test(original)) {
            found.push(forbiddenWord);
        }
    }
    return found;
}
function moderateContent(text) {
    if (!text || typeof text !== 'string' || text.trim() === '') {
        return { approved: true, flagged: false };
    }
    const hasForbiddenContent = containsForbiddenContent(text);
    if (hasForbiddenContent) {
        const foundWords = findForbiddenWords(text);
        return {
            approved: false,
            flagged: true,
            reason: 'Conteúdo contém palavras proibidas',
            foundWords
        };
    }
    return { approved: true, flagged: false };
}
/**
 * Moderate post name
 */
function moderatePostName(nome) {
    const result = moderateContent(nome);
    return result.approved;
}
/**
 * Moderate post description
 */
function moderatePostDescription(descricao) {
    const result = moderateContent(descricao);
    return result.approved;
}
//# sourceMappingURL=contentModerationService.js.map