
import { useState } from 'react';
import './App.css';

const categories = [
  'Уборка и санитарное состояние',
  'Зимнее содержание',
  'Освещение',
  'Дороги и тротуары',
  'Благоустройство',
  'Озеленение',
];

const statuses = [
  'Новое',
  'В работе',
  'Требуется уточнение',
  'Решено',
];

function App() {
  const [page, setPage] = useState('home');

  const [form, setForm] = useState({
    category: '',
    district: '',
    street: '',
    houseNumber: '',
    description: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdReport, setCreatedReport] = useState(null);

  const [trackingForm, setTrackingForm] = useState({
    id: '',
    secretCode: '',
  });
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [trackedReport, setTrackedReport] = useState(null);

  // Данные кабинета организации
  const [organizations, setOrganizations] = useState([]);
  const [organizationForm, setOrganizationForm] = useState({
    organizationId: '',
    password: '',
  });
  const [currentOrganization, setCurrentOrganization] = useState(null);
  const [organizationReports, setOrganizationReports] = useState([]);
  const [organizationLoading, setOrganizationLoading] = useState(false);
  const [organizationError, setOrganizationError] = useState('');

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function handleTrackingChange(event) {
    const { name, value } = event.target;

    setTrackingForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }


async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (form.description.trim().length < 15) {
      setError('Описание слишком короткое. Добавьте подробности (не менее 15 символов).');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch('http://localhost:3000/api/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(form),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Не удалось отправить обращение');
      }

      setCreatedReport(data.report);
      setPage('success');
      setForm({
        category: '',
        district: '',
        street: '',
        houseNumber: '',
        description: '',
      });
    } catch (err) {
      setError(err.message || 'Не удалось связаться с сервером');
    } finally {
      setLoading(false);
    }
  }

  
  async function handleTrackReport(event) {
    event.preventDefault();
    setTrackingError('');
    setTrackedReport(null);
    setTrackingLoading(true);

    try {
      const response = await fetch(
        `http://localhost:3000/api/reports/${encodeURIComponent(trackingForm.id)}?secretCode=${encodeURIComponent(trackingForm.secretCode)}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Не удалось найти обращение');
      }

      setTrackedReport(data);
    } catch (err) {
      setTrackingError(err.message || 'Не удалось связаться с сервером');
    } finally {
      setTrackingLoading(false);
    }
  }

  function goHome() {
    setPage('home');
    setError('');
    setTrackingError('');
    setOrganizationError('');
  }

  function openTracking() {
    setPage('track');
    setTrackedReport(null);
    setTrackingError('');
  }

  // Открытие страницы входа для организаций
  async function openOrganizationLogin() {
    setPage('org-login');
    setOrganizationError('');
    setOrganizationForm({
      organizationId: '',
      password: '',
    });

    try {
      const response = await fetch(
        'http://localhost:3000/api/organizations'
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Не удалось загрузить организации');
      }

      setOrganizations(data);
    } catch (err) {
      setOrganizationError(
        err.message || 'Не удалось связаться с сервером'
      );
    }
  }

  function handleOrganizationChange(event) {
    const { name, value } = event.target;

    setOrganizationForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  // Загрузка обращений выбранной организации
  async function loadOrganizationReports(organizationId) {
    const response = await fetch(
      `http://localhost:3000/api/organizations/${encodeURIComponent(organizationId)}/reports`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Не удалось загрузить обращения');
    }

    setOrganizationReports(data);
  }

  // Вход в кабинет организации
  async function handleOrganizationLogin(event) {
    event.preventDefault();
    setOrganizationError('');
    setOrganizationLoading(true);

    try {
      const response = await fetch(
        'http://localhost:3000/api/organizations/login',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(organizationForm),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Не удалось выполнить вход');
      }

      setCurrentOrganization(data.organization);

      await loadOrganizationReports(data.organization.id);

      setPage('org-dashboard');
    } catch (err) {
      setOrganizationError(
        err.message || 'Не удалось связаться с сервером'
      );
    } finally {
      setOrganizationLoading(false);
    }
  }

  // Изменение статуса обращения
  async function handleOrganizationStatusChange(reportId, status) {
    setOrganizationError('');

    try {
      const response = await fetch(
        `http://localhost:3000/api/reports/${encodeURIComponent(reportId)}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Не удалось изменить статус');
      }

      await loadOrganizationReports(currentOrganization.id);
    } catch (err) {
      setOrganizationError(
        err.message || 'Не удалось изменить статус обращения'
      );
    }
  }

  function logoutOrganization() {
    setCurrentOrganization(null);
    setOrganizationReports([]);
    setPage('home');
  }

  // Группировка обращений по карточкам инцидентов
  const incidentGroups = organizationReports.reduce((groups, report) => {
    const groupId = report.incidentId || report.id;

    if (!groups[groupId]) {
      groups[groupId] = [];
    }

    groups[groupId].push(report);
    return groups;
  }, {});

  return (
    <div className="app">
      <header className="header">
        <button className="logo" onClick={goHome}>
          <span className="logo-icon">
            <svg
              viewBox="0 0 24 24"
              width="28"
              height="28"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 11 12 3l9 8" />
              <path d="M5 10v11h14V10" />
              <path d="M9 21v-6h6v6" />
              <path
                d="M15 3c0-1.5 1.5-2.5 3.5-2.5C18.5 3 17 5 15 5"
                stroke="#d8dfb9"
                strokeWidth="2"
              />
              <path d="M15 5l2-2" stroke="#d8dfb9" strokeWidth="1.5" />
            </svg>
          </span>
          <span>Комфортная среда</span>
        </button>

        <nav className="navigation">
          <button onClick={goHome}>Главная</button>
          <button onClick={() => setPage('create')}>
            Подать обращение
          </button>
          <button onClick={openTracking}>Проверить статус</button>
          <button onClick={openOrganizationLogin}>Для организаций</button>
        </nav>
      </header>

      <main>
        {page === 'home' && (
          <section className="hero">
            <div className="hero-content">
              <p className="eyebrow">ГОРОД НАЧИНАЕТСЯ С НАС</p>

              <h1>
                Сделаем город
                <br />
                <span>комфортнее вместе</span>
              </h1>

              <p className="hero-description">
                Замечаете проблему во дворе, на улице или в общественном
                пространстве? Расскажите о ней, чтобы помочь сделать
                окружающую среду лучше.
              </p>

              <button
                className="primary-button"
                onClick={() => setPage('create')}
              >
                Сообщить о проблеме
                <span>→</span>
              </button>

              <div className="hero-note">
                Без регистрации · Несколько минут на заполнение
              </div>

              <button className="back-button" onClick={openTracking}>
                Уже отправили обращение? Проверить статус →
              </button>
            </div>

            <div className="hero-illustration">
              <div className="illustration-circle">
                <svg
                  className="illustration-art"
                  viewBox="0 0 240 200"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M25 92L85 38L145 92V165H25V92Z"
                    stroke="#777e60"
                    strokeWidth="6"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M70 165V119H100V165"
                    stroke="#777e60"
                    strokeWidth="5"
                  />
                  <path
                    d="M184 164V105"
                    stroke="#9c845f"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M184 115C159 115 151 94 163 78C175 63 195 70 198 85C217 88 220 113 201 120"
                    fill="#aab18b"
                  />
                  <path
                    d="M184 164V125"
                    stroke="#9c845f"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <div className="illustration-caption">
                Комфорт начинается с внимания к деталям
              </div>
            </div>
          </section>
        )}

        {page === 'create' && (
          <section className="form-section">
            <button className="back-button" onClick={goHome}>
              ← На главную
            </button>

            <div className="section-heading">
              <p className="eyebrow">ОБРАТНАЯ СВЯЗЬ</p>
              <h1>Сообщить о проблеме</h1>
              <p>
                Опишите, что произошло, и укажите место, где требуется
                внимание.
              </p>
            </div>

            <form className="report-form" onSubmit={handleSubmit}>
              <label>
                Категория проблемы
                <select
                  name="category"
                  value={form.category}
                  onChange={handleChange}
                  required
                >
                  <option value="">Выберите категорию</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>

              <label>
  Район
  <select
    name="district"
    value={form.district}
    onChange={handleChange}
    required
  >
    <option value="">Выберите район</option>
    <option value="Центральный район">Центральный район</option>
    <option value="Северный район">Северный район</option>
    <option value="Южный район">Южный район</option>
  </select>
    </label>

    <label>
      Улица
      <input
        type="text"
        name="street"
        value={form.street}
        onChange={handleChange}
        placeholder="Например: Лесная"
        required
      />
    </label>

    <label>
      Номер дома
      <input
        type="number"
        name="houseNumber"
        value={form.houseNumber}
        onChange={handleChange}
        placeholder="Например: 15"
        min="1"
        step="1"
        required
      />
    </label>

              <label>
                Описание проблемы
                <textarea
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  placeholder="Расскажите подробнее, что произошло..."
                  rows="5"
                  required
                />
              </label>

              <div className="form-note">
                После отправки вы получите номер обращения и секретный код.
                С их помощью можно будет проверить статус.
              </div>

              {error && <p className="error-message">{error}</p>}

              <button
                className="primary-button submit-button"
                type="submit"
                disabled={loading}
              >
                {loading ? 'Отправляем...' : 'Отправить обращение'}
              </button>
            </form>
          </section>
        )}

        {page === 'success' && createdReport && (
          <section className="success-section">
            <div className="success-icon">✓</div>
            <p className="eyebrow">ОБРАЩЕНИЕ СОЗДАНО</p>
            <h1>Спасибо за ваше участие!</h1>
            <p>
              Обращение сохранено в демонстрационной системе.
              Оно ещё не передано официальной организации.
            </p>

            <div className="credentials">
              <div>
                <span>Номер обращения</span>
                <strong>{createdReport.id}</strong>
              </div>
              <div>
                <span>Секретный код</span>
                <strong>{createdReport.secretCode}</strong>
              </div>
            </div>

            <p className="form-note">
              Сохраните эти данные: они понадобятся для проверки статуса.
            </p>

            <button
              className="primary-button"
              onClick={openTracking}
            >
              Проверить статус
            </button>
          </section>
        )}

        {page === 'track' && (
          <section className="form-section">
            <button className="back-button" onClick={goHome}>
              ← На главную
            </button>

            <div className="section-heading">
              <p className="eyebrow">ОТСЛЕЖИВАНИЕ</p>
              <h1>Проверить статус обращения</h1>
              <p>
                Введите номер обращения и секретный код, которые вы
                получили после отправки.
              </p>
            </div>

            <form className="report-form" onSubmit={handleTrackReport}>
              <label>
                Номер обращения
                <input
                  type="text"
                  name="id"
                  value={trackingForm.id}
                  onChange={handleTrackingChange}
                  placeholder="Введите номер обращения"
                  required
                />
              </label>

              <label>
                Секретный код
                <input
                  type="text"
                  name="secretCode"
                  value={trackingForm.secretCode}
                  onChange={handleTrackingChange}
                  placeholder="Введите секретный код"
                  required
                />
              </label>

              {trackingError && (
                <p className="error-message">{trackingError}</p>
              )}

              <button
                className="primary-button submit-button"
                type="submit"
                disabled={trackingLoading}
              >
                {trackingLoading ? 'Проверяем...' : 'Проверить'}
              </button>
            </form>

            {trackedReport && (
              <div className="tracking-result">
                <p className="eyebrow">ИНФОРМАЦИЯ ОБ ОБРАЩЕНИИ</p>
                <h2>Обращение найдено</h2>

                <div className="tracking-status">
                  <span>Текущий статус: </span>
                  <strong>{trackedReport.status}</strong>
                </div>

                <div className="tracking-details">
                  <div>
                    <span>Категория: </span>
                    <strong>{trackedReport.category}</strong>
                  </div>

                  <div>
                    <span>Адрес: </span>
                    <strong>{trackedReport.location}</strong>
                  </div>

                  <div>
                    <span>Описание: </span>
                    <strong>{trackedReport.description}</strong>
                  </div>

                  <div>
                    <span>Ответственная организация: </span>
                    <strong>
                      {trackedReport.organizationName || 'Пока не определена'}
                    </strong>
                  </div>
                </div>

                <p className="form-note">
                  Это демонстрационная система. Данные не означают,
                  что проблема уже устранена.
                </p>
              </div>
            )}
          </section>
        )}

        {page === 'org-login' && (
          <section className="form-section">
            <button className="back-button" onClick={goHome}>
              ← На главную
            </button>

            <div className="section-heading">
              <p className="eyebrow">ЛИЧНЫЙ КАБИНЕТ</p>
              <h1>Вход для организаций</h1>
              <p>
                Выберите свою организацию и введите демонстрационный пароль.
              </p>
            </div>

            <form
              className="report-form"
              onSubmit={handleOrganizationLogin}
            >
              <label>
                Организация
                <select
                  name="organizationId"
                  value={organizationForm.organizationId}
                  onChange={handleOrganizationChange}
                  required
                >
                  <option value="">Выберите организацию</option>
                  {organizations.map((organization) => (
                    <option
                      key={organization.id}
                      value={organization.id}
                    >
                      {organization.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Пароль
                <input
                  type="password"
                  name="password"
                  value={organizationForm.password}
                  onChange={handleOrganizationChange}
                  placeholder="Введите пароль"
                  required
                />
              </label>

              <p className="form-note">
                Демонстрационный пароль: demo123
              </p>

              {organizationError && (
                <p className="error-message">{organizationError}</p>
              )}

              <button
                className="primary-button submit-button"
                type="submit"
                disabled={organizationLoading}
              >
                {organizationLoading ? 'Выполняется вход...' : 'Войти'}
              </button>
            </form>
          </section>
        )}

        {page === 'org-dashboard' && currentOrganization && (
          <section className="form-section organization-dashboard">
            <button className="back-button" onClick={logoutOrganization}>
              ← Выйти из кабинета
            </button>

            <div className="section-heading">
              <p className="eyebrow">КАБИНЕТ ОРГАНИЗАЦИИ</p>
              <h1>{currentOrganization.name}</h1>
              <p>
                Обращения, направленные вашей организации в демонстрационной
                системе.
              </p>
            </div>

            <div className="organization-summary">
              <strong>Всего обращений: {organizationReports.length}</strong>
            </div>

            {organizationError && (
              <p className="error-message">{organizationError}</p>
            )}

            {organizationReports.length === 0 ? (
              <div className="tracking-result">
                <h2>Обращений пока нет</h2>
                <p>
                  Когда обращения будут направлены вашей организации,
                  они появятся здесь.
                </p>
              </div>
            ) : (
              
              
<div className="incident-list">
  {Object.entries(incidentGroups).map(([incidentId, reports]) => (
    <article className="incident-card" key={incidentId}>
      <div className="incident-heading">
        <div className="incident-heading">
          <h2>{reports[0].category}</h2>
        </div>
      </div>

      <p className="incident-location">
        {reports[0].location}
      </p>

      {reports.some((report) => report.spamDetected) && (
      <div className="possible-similar-warning">
        <strong>Обращение требует дополнительной проверки</strong>

        <p>
          Автоматическая проверка обнаружила следующие признаки:
        </p>

        <ul>
          {[...new Set(
            reports
              .filter((report) => report.spamDetected)
              .flatMap((report) => report.spamReasons || [])
          )].map((reason, index) => (
            <li key={index}>{reason}</li>
          ))}
        </ul>
      </div>
    )}

      {reports.some((report) => report.possibleSimilarReport) && (
        <div className="possible-similar-warning">
          <strong>Возможно, это уже зарегистрированная проблема</strong>

          <p>
            Найдено похожее обращение по адресу:
            {' '}
            {reports.find((report) => report.possibleSimilarReport)
              .possibleSimilarReport.location}
          </p>

          <p>
            {
              reports.find((report) => report.possibleSimilarReport)
                .possibleSimilarReport.description
            }
          </p>

          <p>
            Проверьте, не относится ли обращение к существующей проблеме.
          </p>
        </div>
      )}

      <div className="incident-reports">
        <strong>Обращения жителей</strong>

        {reports.map((report) => (
          <details className="organization-report" key={report.id}>
            <summary>
              Обращение № {report.id}
            </summary>

            <div className="organization-report-details">
            <p>{report.description}</p>

            <p>
              Статус обращения: <strong>{report.status}</strong>
            </p>

            <p>
              Дата поступления:{' '}
              {new Date(report.createdAt).toLocaleString('ru-RU')}
            </p>
          </div>
        </details>
        ))}
      </div>

      <div className="incident-status-control">
        <p>
          Общий статус проблемы:{' '}
          <strong>{reports[0].incidentStatus || reports[0].status}</strong>
        </p>

        <label>
          Изменить статус:
          <select
            value={reports[0].incidentStatus || reports[0].status}
            onChange={(event) =>
              handleOrganizationStatusChange(
                reports[0].id,
                event.target.value
              )
            }
          >
            {statuses.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
      </div>
    </article>
  ))}
</div>


            )}

            <p className="form-note">
              Это демонстрационный кабинет. Изменение статусов не означает,
              что проблема фактически устранена.
            </p>
          </section>
        )}
      </main>

      <footer className="footer">
        <span>Комфортная среда</span>
        <span>Демонстрационный прототип</span>
      </footer>
    </div>
  );
}

export default App;
