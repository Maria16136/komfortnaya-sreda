
const express = require('express');
const cors = require('cors');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = 3000;

const DATA_FILE = path.join(__dirname, 'data', 'reports.json');
const ORGANIZATIONS_FILE = path.join(__dirname, 'data', 'organizations.json');
const INCIDENTS_FILE = path.join(__dirname, 'data', 'incidents.json');
const { analyzeReport } = require('./services/reportAnalyzer');
const serviceZonesPath = path.join(__dirname, 'data', 'serviceZones.json');


app.use(cors());
app.use(express.json());

// Чтение обращений из файла
async function readReports() {
  try {
    const data = await fs.readFile(DATA_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

// Сохранение обращений в файл
async function saveReports(reports) {
  await fs.writeFile(
    DATA_FILE,
    JSON.stringify(reports, null, 2),
    'utf8'
  );
}

// Чтение карточек инцидентов
async function readIncidents() {
  try {
    const data = await fs.readFile(
      INCIDENTS_FILE,
      'utf8'
    );
    return JSON.parse(data);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

// Сохранение карточек инцидентов
async function saveIncidents(incidents) {
  await fs.writeFile(
    INCIDENTS_FILE,
    JSON.stringify(incidents, null, 2),
    'utf8'
  );
}

// Чтение списка организаций
async function readOrganizations() {
  const data = await fs.readFile(ORGANIZATIONS_FILE, 'utf8');
  return JSON.parse(data);
}

// Нормализация названия улицы для сравнения
function normalizeStreet(street) {
  return String(street || '')
    .toLowerCase()
    .trim()
    .replace(/^улица\s+/, '')
    .replace(/^ул\.\s*/, '')
    .replace(/\s+/g, ' ');
}

// Поиск зоны обслуживания по адресу и категории
function findServiceZone(
  category,
  district,
  street,
  houseNumber,
  serviceZones
) {
  const normalizedStreet = normalizeStreet(street);
  const number = Number(houseNumber);

  if (!Number.isInteger(number) || number < 1) {
    return null;
  }

  return serviceZones.find((zone) =>
    zone.category === category &&
    zone.district === district &&
    normalizeStreet(zone.street) === normalizedStreet &&
    number >= zone.houseFrom &&
    number <= zone.houseTo
  ) || null;
}


// Проверка понятности описания
function checkDescription(description) {
  const text = description.trim();

  if (text.length < 15) {
    return {
      isClear: false,
      message: 'Описание слишком короткое. Добавьте подробности.',
    };
  }

  return {
    isClear: true,
    message: 'Описание принято.',
  };
}


// Подготовка текста для сравнения
function normalizeText(text) {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// Сравнение двух описаний
function calculateSimilarity(first, second) {
  const words1 = new Set(normalizeText(first));
  const words2 = new Set(normalizeText(second));

  if (words1.size === 0 || words2.size === 0) {
    return 0;
  }

  const intersection = [...words1].filter((word) => words2.has(word));
  const union = new Set([...words1, ...words2]);

  return intersection.length / union.size;
}

// Поиск похожего обращения
function findSimilarReport(newReport, reports) {
  const newAddress = normalizeText(newReport.location).join(' ');
  const newTerritory = normalizeText(newReport.territory || '').join(' ');

  // Если указан только район, автоматическое объединение запрещено
  if (!newTerritory || newAddress === newTerritory) {
    return null;
  }

  return reports.find((report) => {
    if (report.category !== newReport.category) {
      return false;
    }

    const oldAddress = normalizeText(report.location).join(' ');
    const oldTerritory = normalizeText(report.territory || '').join(' ');

    // У старого обращения тоже должен быть полный адрес
    if (!oldTerritory || oldAddress === oldTerritory) {
      return false;
    }

    const sameAddress = oldAddress === newAddress;

    if (!sameAddress) {
      return false;
    }

    return calculateSimilarity(
      report.description,
      newReport.description
    ) >= 0.25;
  }) || null;
}


function findPossibleSimilarReport(newReport, reports) {
  return reports.find((report) => {
    if (report.category !== newReport.category) {
      return false;
    }

    if (!newReport.territory || report.territory !== newReport.territory) {
      return false;
    }

    const newAddress = normalizeText(newReport.location).join(' ');
    const oldAddress = normalizeText(report.location).join(' ');

    // Адреса должны полностью совпадать
    if (newAddress !== oldAddress) {
      return false;
    }

    // Описания должны хотя бы немного совпадать
    return calculateSimilarity(
      report.description,
      newReport.description
    ) >= 0.08;
  }) || null;
}


// Проверка работоспособности сервера
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Сервер «Комфортная среда» работает',
  });
});


// Получение списка организаций для формы входа
app.get('/api/organizations', async (req, res) => {
  try {
    const organizations = await readOrganizations();

    res.json(
      organizations.map((organization) => ({
        id: organization.id,
        name: organization.name,
      }))
    );
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: 'Не удалось получить список организаций',
    });
  }
});

// Вход в кабинет организации
app.post('/api/organizations/login', async (req, res) => {
  try {
    const { organizationId, password } = req.body;

    if (!organizationId || !password) {
      return res.status(400).json({
        message: 'Выберите организацию и введите пароль',
      });
    }

    if (password !== 'demo123') {
      return res.status(401).json({
        message: 'Неверный пароль',
      });
    }

    const organizations = await readOrganizations();

    const organization = organizations.find(
      (item) => item.id === organizationId
    );

    if (!organization) {
      return res.status(404).json({
        message: 'Организация не найдена',
      });
    }

    res.json({
      message: 'Вход выполнен',
      organization: {
        id: organization.id,
        name: organization.name,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: 'Не удалось выполнить вход',
    });
  }
});


 // Получение обращений конкретной организации
app.get('/api/organizations/:id/reports', async (req, res) => {
  try {
    const { id } = req.params;

    const organizations = await readOrganizations();
    const organization = organizations.find(
      (item) => item.id === id
    );

    if (!organization) {
      return res.status(404).json({
        message: 'Организация не найдена',
      });
    }

    const reports = await readReports();
    const incidents = await readIncidents();

    const organizationReports = reports
      .filter((report) => report.organizationId === id)
      .map((report) => ({
        id: report.id,
        category: report.category,
        location: report.location,
        description: report.description,
        status: report.status,
        createdAt: report.createdAt,
        incidentId: report.incidentId,
        possibleSimilarReport: report.possibleSimilarReport || null,
        spamDetected: report.analysis?.spamDetected || false,
        spamReasons: report.analysis?.spamReasons || [],
        incidentStatus: incidents.find(
  (incident) => incident.id === report.incidentId
)?.status || report.status,
      }));

    res.json(organizationReports);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: 'Не удалось получить обращения организации',
    });
  }
});


// Получение всех обращений
app.get('/api/reports', async (req, res) => {
  try {
    const reports = await readReports();
    res.json(reports);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Не удалось получить обращения' });
  }
});

// Получение обращения по номеру и секретному коду
app.get('/api/reports/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { secretCode } = req.query;

    const reports = await readReports();

    const report = reports.find(
      (item) => item.id === id
    );

    if (!report || report.secretCode !== secretCode) {
      return res.status(404).json({
        message: 'Обращение не найдено. Проверьте номер и секретный код.'
      });
    }

    res.json({
      id: report.id,
      category: report.category,
      location: report.location,
      description: report.description,
      status: report.status,
      createdAt: report.createdAt,
      organizationName: report.organizationName,
      incidentId: report.incidentId
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: 'Не удалось получить обращение'
    });
  }
});


// Изменение статуса обращения

app.patch('/api/reports/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const allowedStatuses = [
      'Новое',
      'В работе',
      'Требуется уточнение',
      'Решено',
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        message: 'Указан недопустимый статус',
      });
    }

    const reports = await readReports();
    const incidents = await readIncidents();

    const report = reports.find((item) => item.id === id);

    if (!report) {
      return res.status(404).json({
        message: 'Обращение не найдено',
      });
    }

    const incident = incidents.find(
      (item) => item.id === report.incidentId
    );

    if (!incident) {
      return res.status(404).json({
        message: 'Инцидент не найден',
      });
    }

    // Обновляем общий статус инцидента
    incident.status = status;

    // Обновляем статус всех связанных обращений
    for (const reportId of incident.reportIds) {
      const relatedReport = reports.find(
        (item) => item.id === reportId
      );

      if (relatedReport) {
        relatedReport.status = status;
      }
    }

    await saveReports(reports);
    await saveIncidents(incidents);

    res.json({
      message: 'Статус инцидента обновлён',
      incident,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: 'Не удалось изменить статус инцидента',
    });
  }
});



app.post('/api/reports', async (req, res) => {
  try {
    const {
      category,
      district,
      street,
      houseNumber,
      description,
    } = req.body;

    // Проверка заполнения полей
    if (
      !category ||
      !district?.trim() ||
      !street?.trim() ||
      !houseNumber ||
      !description?.trim()
    ) {
      return res.status(400).json({
        message: 'Заполните категорию, район, улицу, номер дома и описание обращения',
      });
    }

    const number = Number(houseNumber);

    if (!Number.isInteger(number) || number < 1) {
      return res.status(400).json({
        message: 'Укажите корректный номер дома',
      });
    }

    if (description.trim().length < 15) {
      return res.status(400).json({
        message: 'Описание слишком короткое. Добавьте подробности (не менее 15 символов).',
      });
    }

    // Формирование полного адреса
    const location = `${district.trim()}, улица ${street.trim()}, дом ${number}`;

    // Анализ обращения
    const analysis = analyzeReport({
      category,
      location,
      description,
    });

    const reports = await readReports();
    const organizations = await readOrganizations();
    const incidents = await readIncidents();

    // Проверка описания
    const descriptionCheck = checkDescription(description);

    // Поиск подходящей зоны обслуживания
    const serviceZones = JSON.parse(
      await fs.readFile(serviceZonesPath, 'utf8')
    );

    const serviceZone = findServiceZone(
      category,
      district.trim(),
      street.trim(),
      number,
      serviceZones
    );

    // Определение ответственной организации по найденной зоне
    const organization = serviceZone
      ? organizations.find(
          (item) => item.id === serviceZone.organizationId
        )
      : null;

    const needsClarification =
  !descriptionCheck.isClear ||
  analysis.spamDetected ||
  !serviceZone ||
  !organization;

    const report = {
      id: crypto.randomUUID(),
      secretCode: crypto.randomBytes(4).toString('hex'),
      category,
      location,
      description: description.trim(),
      status: needsClarification
        ? 'Требуется уточнение'
        : 'Новое',
      createdAt: new Date().toISOString(),
      organizationId: organization?.id || null,
      organizationName: organization?.name || null,
      territory: district.trim(),
      incidentId: null,
      officialDelivery: false,
      analysis: {
        ...analysis,
        descriptionCheck,
        routingMessage: organization
          ? `В демонстрационной системе выбрана организация: ${organization.name}`
          : 'Не удалось определить ответственную организацию по указанному адресу и категории.',
      },
    };

    // Поиск похожего обращения
    const similarReport = findSimilarReport(report, reports);

    const possibleSimilarReport = similarReport
      ? null
      : findPossibleSimilarReport(report, reports);

    if (possibleSimilarReport) {
      report.possibleSimilarReport = {
        id: possibleSimilarReport.id,
        description: possibleSimilarReport.description,
        location: possibleSimilarReport.location,
      };
    }

    let incident;

    if (similarReport) {
      // Проверяем, есть ли уже карточка инцидента
      incident = incidents.find(
        (item) => item.id === similarReport.incidentId
      );

      if (!incident) {
        // Создаём общую карточку для двух обращений
        incident = {
          id: crypto.randomUUID(),
          category: report.category,
          location: report.location,
          description: report.description,
          status: similarReport.status || report.status,
          createdAt: new Date().toISOString(),
          reportIds: [similarReport.id, report.id],
        };

        incidents.push(incident);
        similarReport.incidentId = incident.id;
      } else {
        // Добавляем новое обращение в существующий инцидент
        if (!incident.status) {
          incident.status = similarReport.status || report.status;
        }

        incident.reportIds.push(report.id);
      }

      // Синхронизируем статус нового обращения с инцидентом
      report.status = needsClarification
        ? 'Требуется уточнение'
        : incident.status;
    } else {
      // Создаём отдельную карточку для нового инцидента
      incident = {
        id: crypto.randomUUID(),
        category: report.category,
        location: report.location,
        description: report.description,
        status: report.status,
        createdAt: new Date().toISOString(),
        reportIds: [report.id],
      };

      incidents.push(incident);
    }

    report.incidentId = incident.id;

    reports.push(report);

    await saveReports(reports);
    await saveIncidents(incidents);

    res.status(201).json({
      message: 'Обращение сохранено',
      report,
      incident,
      similarReport: similarReport
        ? {
            id: similarReport.id,
            description: similarReport.description,
          }
        : null,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: 'Не удалось сохранить обращение',
    });
  }
});


// Запуск сервера
app.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
});
