
const CATEGORY_KEYWORDS = {
  'Уборка и санитарное состояние': [
    'мусор', 'грязь', 'уборка', 'контейнер', 'свалка',
    'листья', 'загрязнение', 'убрать'
  ],
  'Зимнее содержание': [
    'снег', 'лед', 'лёд', 'гололед', 'гололёд',
    'сосульки', 'наледь', 'скользко', 'посыпать'
  ],
  'Освещение': [
    'фонарь', 'свет', 'освещение', 'лампа',
    'темно', 'не горит', 'перегорел'
  ],
  'Дороги и тротуары': [
    'яма', 'асфальт', 'дорога', 'тротуар',
    'бордюр', 'покрытие', 'провал', 'разметка'
  ],
  'Благоустройство': [
    'скамейка', 'лавочка', 'площадка', 'забор',
    'урна', 'качели', 'оборудование'
  ],
  'Озеленение': [
    'дерево', 'куст', 'газон', 'трава',
    'ветки', 'растение', 'озеленение'
  ]
};

function normalizeText(text) {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}


function checkSpam(description) {
  const text = description.trim();
  const words = normalizeText(text);

  const hasLink = /https?:\/\/|www\./i.test(text);

  const hasRepeatedCharacters = /(.)\1{7,}/iu.test(text);

  const hasRepeatedWords = words.length >= 5 &&
    new Set(words).size / words.length < 0.4;

  // Проверка длинных слов с повторяющимися сочетаниями символов
  const hasLowCharacterVariety = words.some(word =>
    word.length >= 12 &&
    new Set(word).size / word.length <= 0.3
  );

  const reasons = [];

  if (hasLink) {
    reasons.push('В описании обнаружена ссылка.');
  }

  if (hasRepeatedCharacters) {
    reasons.push('Обнаружено большое количество повторяющихся символов.');
  }

  if (hasRepeatedWords) {
    reasons.push('В описании слишком много повторяющихся слов.');
  }

  if (hasLowCharacterVariety) {
    reasons.push('Обнаружена подозрительная последовательность повторяющихся символов.');
  }

  return {
    isSuspicious: reasons.length > 0,
    reasons
  };
}


function checkCategory(category, description) {
  const keywords = CATEGORY_KEYWORDS[category];

  if (!keywords) {
    return {
      matches: null,
      message: 'Для этой категории пока нет правил проверки.'
    };
  }

  const text = normalizeText(description);

  const matches = keywords.filter(keyword => {
    const keywordWords = normalizeText(keyword);

    return keywordWords.every(word => text.includes(word));
  });

  if (matches.length > 0) {
    return {
      matches: true,
      message: 'Описание содержит слова, соответствующие категории.'
    };
  }

  return {
    matches: false,
    message: 'Возможно, описание не соответствует выбранной категории.'
  };
}

function getClarifyingQuestions(location, description) {
  const questions = [];
  const text = normalizeText(description);

  const hasHouseNumber = /\b(дом|д\.|корпус|кв)\s*\d+/iu.test(location);

  if (!hasHouseNumber) {
    questions.push('Укажите номер дома или ближайшего здания.');
  }

  if (text.length < 8) {
    questions.push('Опишите проблему подробнее.');
  }

  if (!text.some(word =>
    ['возле', 'рядом', 'около', 'напротив', 'между'].includes(word)
  )) {
    questions.push('Уточните, где именно находится проблема.');
  }

  return questions;
}

function analyzeReport({ category, location, description }) {
  const errors = [];
  const warnings = [];

  if (!description || description.trim().length < 15) {
    errors.push('Описание должно содержать не менее 15 символов.');
  }

  const spam = checkSpam(description || '');

  if (spam.isSuspicious) {
    warnings.push(...spam.reasons);
  }

  const categoryCheck = checkCategory(category, description || '');

  if (categoryCheck.matches === false) {
    warnings.push(categoryCheck.message);
  }

  const questions = getClarifyingQuestions(
    location || '',
    description || ''
  );

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    questions,
    categoryMatches: categoryCheck.matches,
    spamDetected: spam.isSuspicious,
    spamReasons: spam.reasons
  };
}

module.exports = {
  analyzeReport
};
