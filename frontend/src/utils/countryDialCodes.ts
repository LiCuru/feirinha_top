export type CountryDialCode = {
  code: string; // ISO Alpha-2 (approx)
  name: string;
  dial: string; // digits only, e.g., "55"
  flag: string; // emoji flag
};

export const COUNTRY_DIAL_CODES: CountryDialCode[] = [
  // Américas
  { code: 'BR', name: 'Brasil', dial: '55', flag: '🇧🇷' },
  { code: 'AR', name: 'Argentina', dial: '54', flag: '🇦🇷' },
  { code: 'BO', name: 'Bolívia', dial: '591', flag: '🇧�' },
  { code: 'CA', name: 'Canadá', dial: '1', flag: '🇨🇦' },
  { code: 'CL', name: 'Chile', dial: '56', flag: '🇨🇱' },
  { code: 'CO', name: 'Colômbia', dial: '57', flag: '🇨🇴' },
  { code: 'CR', name: 'Costa Rica', dial: '506', flag: '🇨🇷' },
  { code: 'CU', name: 'Cuba', dial: '53', flag: '🇨🇺' },
  { code: 'DO', name: 'República Dominicana', dial: '1809', flag: '🇩🇴' },
  { code: 'EC', name: 'Equador', dial: '593', flag: '🇪🇨' },
  { code: 'SV', name: 'El Salvador', dial: '503', flag: '🇸🇻' },
  { code: 'GF', name: 'Guiana Francesa', dial: '594', flag: '🇬🇫' },
  { code: 'GT', name: 'Guatemala', dial: '502', flag: '🇬🇹' },
  { code: 'GY', name: 'Guiana', dial: '592', flag: '🇬🇾' },
  { code: 'HN', name: 'Honduras', dial: '504', flag: '🇭🇳' },
  { code: 'JM', name: 'Jamaica', dial: '1876', flag: '🇯🇲' },
  { code: 'MX', name: 'México', dial: '52', flag: '🇲🇽' },
  { code: 'NI', name: 'Nicarágua', dial: '505', flag: '🇳🇮' },
  { code: 'PA', name: 'Panamá', dial: '507', flag: '🇵🇦' },
  { code: 'PE', name: 'Peru', dial: '51', flag: '🇵🇪' },
  { code: 'PY', name: 'Paraguai', dial: '595', flag: '🇵🇾' },
  { code: 'SR', name: 'Suriname', dial: '597', flag: '🇸🇷' },
  { code: 'TT', name: 'Trinidad e Tobago', dial: '1868', flag: '🇹🇹' },
  { code: 'UY', name: 'Uruguai', dial: '598', flag: '🇺🇾' },
  { code: 'US', name: 'Estados Unidos', dial: '1', flag: '🇺🇸' },
  { code: 'VE', name: 'Venezuela', dial: '58', flag: '🇻🇪' },

  // Europa
  { code: 'DE', name: 'Alemanha', dial: '49', flag: '🇩🇪' },
  { code: 'AD', name: 'Andorra', dial: '376', flag: '🇦🇩' },
  { code: 'AL', name: 'Albânia', dial: '355', flag: '🇦🇱' },
  { code: 'AT', name: 'Áustria', dial: '43', flag: '🇦🇹' },
  { code: 'BE', name: 'Bélgica', dial: '32', flag: '🇧🇪' },
  { code: 'BG', name: 'Bulgária', dial: '359', flag: '🇧🇬' },
  { code: 'CY', name: 'Chipre', dial: '357', flag: '🇨🇾' },
  { code: 'HR', name: 'Croácia', dial: '385', flag: '🇭🇷' },
  { code: 'DK', name: 'Dinamarca', dial: '45', flag: '🇩🇰' },
  { code: 'SK', name: 'Eslováquia', dial: '421', flag: '🇸🇰' },
  { code: 'SI', name: 'Eslovênia', dial: '386', flag: '🇸🇮' },
  { code: 'ES', name: 'Espanha', dial: '34', flag: '🇪🇸' },
  { code: 'EE', name: 'Estônia', dial: '372', flag: '🇪🇪' },
  { code: 'FI', name: 'Finlândia', dial: '358', flag: '🇫🇮' },
  { code: 'FR', name: 'França', dial: '33', flag: '🇫🇷' },
  { code: 'GR', name: 'Grécia', dial: '30', flag: '🇬🇷' },
  { code: 'IE', name: 'Irlanda', dial: '353', flag: '🇮🇪' },
  { code: 'IS', name: 'Islândia', dial: '354', flag: '🇮🇸' },
  { code: 'IT', name: 'Itália', dial: '39', flag: '🇮🇹' },
  { code: 'LV', name: 'Letônia', dial: '371', flag: '🇱🇻' },
  { code: 'LI', name: 'Liechtenstein', dial: '423', flag: '🇱🇮' },
  { code: 'LT', name: 'Lituânia', dial: '370', flag: '🇱🇹' },
  { code: 'LU', name: 'Luxemburgo', dial: '352', flag: '🇱🇺' },
  { code: 'MT', name: 'Malta', dial: '356', flag: '🇲🇹' },
  { code: 'MC', name: 'Mônaco', dial: '377', flag: '🇲🇨' },
  { code: 'NO', name: 'Noruega', dial: '47', flag: '🇳🇴' },
  { code: 'NL', name: 'Países Baixos', dial: '31', flag: '🇳🇱' },
  { code: 'PL', name: 'Polônia', dial: '48', flag: '🇵🇱' },
  { code: 'PT', name: 'Portugal', dial: '351', flag: '🇵🇹' },
  { code: 'GB', name: 'Reino Unido', dial: '44', flag: '🇬🇧' },
  { code: 'RO', name: 'Romênia', dial: '40', flag: '🇷🇴' },
  { code: 'RU', name: 'Rússia', dial: '7', flag: '🇷🇺' },
  { code: 'SE', name: 'Suécia', dial: '46', flag: '🇸🇪' },
  { code: 'CH', name: 'Suíça', dial: '41', flag: '🇨🇭' },
  { code: 'TR', name: 'Turquia', dial: '90', flag: '🇹🇷' },
  { code: 'UA', name: 'Ucrânia', dial: '380', flag: '🇺🇦' },

  // África
  { code: 'ZA', name: 'África do Sul', dial: '27', flag: '🇿🇦' },
  { code: 'AO', name: 'Angola', dial: '244', flag: '🇦🇴' },
  { code: 'BJ', name: 'Benim', dial: '229', flag: '🇧🇯' },
  { code: 'BW', name: 'Botsuana', dial: '267', flag: '🇧🇼' },
  { code: 'BF', name: 'Burquina Fasso', dial: '226', flag: '🇧🇫' },
  { code: 'BI', name: 'Burundi', dial: '257', flag: '🇧🇮' },
  { code: 'CM', name: 'Camarões', dial: '237', flag: '🇨🇲' },
  { code: 'TD', name: 'Chade', dial: '235', flag: '🇹🇩' },
  { code: 'KM', name: 'Comores', dial: '269', flag: '🇰🇲' },
  { code: 'CG', name: 'Congo', dial: '242', flag: '🇨🇬' },
  { code: 'CI', name: 'Costa do Marfim', dial: '225', flag: '🇨🇮' },
  { code: 'EG', name: 'Egito', dial: '20', flag: '🇪🇬' },
  { code: 'ET', name: 'Etiópia', dial: '251', flag: '🇪🇹' },
  { code: 'GA', name: 'Gabão', dial: '241', flag: '🇬🇦' },
  { code: 'GH', name: 'Gana', dial: '233', flag: '🇬🇭' },
  { code: 'GN', name: 'Guiné', dial: '224', flag: '🇬🇳' },
  { code: 'GQ', name: 'Guiné Equatorial', dial: '240', flag: '🇬🇶' },
  { code: 'GW', name: 'Guiné-Bissau', dial: '245', flag: '🇬🇼' },
  { code: 'KE', name: 'Quênia', dial: '254', flag: '🇰🇪' },
  { code: 'LR', name: 'Libéria', dial: '231', flag: '🇱🇷' },
  { code: 'LY', name: 'Líbia', dial: '218', flag: '🇱🇾' },
  { code: 'MA', name: 'Marrocos', dial: '212', flag: '🇲🇦' },
  { code: 'MZ', name: 'Moçambique', dial: '258', flag: '🇲🇿' },
  { code: 'NE', name: 'Níger', dial: '227', flag: '🇳🇪' },
  { code: 'NG', name: 'Nigéria', dial: '234', flag: '🇳🇬' },
  { code: 'RW', name: 'Ruanda', dial: '250', flag: '🇷🇼' },
  { code: 'SN', name: 'Senegal', dial: '221', flag: '🇸🇳' },
  { code: 'TZ', name: 'Tanzânia', dial: '255', flag: '🇹🇿' },
  { code: 'TG', name: 'Togo', dial: '228', flag: '🇹🇬' },
  { code: 'TN', name: 'Tunísia', dial: '216', flag: '🇹🇳' },
  { code: 'UG', name: 'Uganda', dial: '256', flag: '🇺🇬' },
  { code: 'ZM', name: 'Zâmbia', dial: '260', flag: '🇿🇲' },
  { code: 'ZW', name: 'Zimbábue', dial: '263', flag: '🇿🇼' },

  // Ásia e Oriente Médio
  { code: 'AE', name: 'Emirados Árabes Unidos', dial: '971', flag: '🇦🇪' },
  { code: 'AF', name: 'Afeganistão', dial: '93', flag: '🇦🇫' },
  { code: 'AM', name: 'Armênia', dial: '374', flag: '🇦🇲' },
  { code: 'AZ', name: 'Azerbaijão', dial: '994', flag: '🇦🇿' },
  { code: 'BD', name: 'Bangladesh', dial: '880', flag: '🇧🇩' },
  { code: 'BH', name: 'Bahrein', dial: '973', flag: '🇧🇭' },
  { code: 'CN', name: 'China', dial: '86', flag: '🇨🇳' },
  { code: 'GE', name: 'Geórgia', dial: '995', flag: '🇬🇪' },
  { code: 'HK', name: 'Hong Kong', dial: '852', flag: '🇭🇰' },
  { code: 'ID', name: 'Indonésia', dial: '62', flag: '🇮🇩' },
  { code: 'IL', name: 'Israel', dial: '972', flag: '🇮🇱' },
  { code: 'IQ', name: 'Iraque', dial: '964', flag: '🇮🇶' },
  { code: 'IR', name: 'Irã', dial: '98', flag: '🇮🇷' },
  { code: 'JO', name: 'Jordânia', dial: '962', flag: '🇯🇴' },
  { code: 'JP', name: 'Japão', dial: '81', flag: '🇯🇵' },
  { code: 'KG', name: 'Quirguistão', dial: '996', flag: '🇰🇬' },
  { code: 'KH', name: 'Camboja', dial: '855', flag: '🇰🇭' },
  { code: 'KR', name: 'Coreia do Sul', dial: '82', flag: '🇰🇷' },
  { code: 'KW', name: 'Kuwait', dial: '965', flag: '🇰🇼' },
  { code: 'KZ', name: 'Cazaquistão', dial: '7', flag: '🇰🇿' },
  { code: 'LB', name: 'Líbano', dial: '961', flag: '🇱🇧' },
  { code: 'LK', name: 'Sri Lanka', dial: '94', flag: '🇱🇰' },
  { code: 'MO', name: 'Macau', dial: '853', flag: '🇲🇴' },
  { code: 'MY', name: 'Malásia', dial: '60', flag: '🇲🇾' },
  { code: 'NP', name: 'Nepal', dial: '977', flag: '🇳�' },
  { code: 'OM', name: 'Omã', dial: '968', flag: '🇴🇲' },
  { code: 'PH', name: 'Filipinas', dial: '63', flag: '🇵🇭' },
  { code: 'PK', name: 'Paquistão', dial: '92', flag: '🇵🇰' },
  { code: 'QA', name: 'Catar', dial: '974', flag: '🇶🇦' },
  { code: 'SA', name: 'Arábia Saudita', dial: '966', flag: '🇸🇦' },
  { code: 'SG', name: 'Singapura', dial: '65', flag: '🇸🇬' },
  { code: 'SY', name: 'Síria', dial: '963', flag: '🇸🇾' },
  { code: 'TH', name: 'Tailândia', dial: '66', flag: '🇹🇭' },
  { code: 'TW', name: 'Taiwan', dial: '886', flag: '🇹🇼' },
  { code: 'UZ', name: 'Uzbequistão', dial: '998', flag: '🇺🇿' },
  { code: 'VN', name: 'Vietnã', dial: '84', flag: '🇻🇳' }
];

export const DEFAULT_COUNTRY = COUNTRY_DIAL_CODES[0]; // BR

export const toSelectOptions = () => {
  // Deduplicate by code+dial to avoid repeated entries
  const seen = new Set<string>();
  const unique = COUNTRY_DIAL_CODES.filter(c => {
    const key = `${c.code}-${c.dial}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // Sort by Portuguese name alphabetically
  const sorted = unique.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt', { sensitivity: 'base' }));
  // Labels without emoji flags to avoid rendering issues on some platforms
  return sorted.map(c => ({
    label: `${c.name} (+${c.dial})`,
    value: c.dial
  }));
};

export function buildE164(dialDigits: string | undefined, local: string | undefined): string | null {
  if (!dialDigits) return null;
  if (!local) return null;
  const cc = String(dialDigits).replace(/\D/g, '');
  const loc = String(local).replace(/\D/g, '');
  if (!cc || !loc) return null;
  const combined = `+${cc}${loc}`;
  // E.164: + and 8..15 digits total
  return /^\+[1-9]\d{7,14}$/.test(combined) ? combined : null;
}
