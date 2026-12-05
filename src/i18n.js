// -----------------------------------------------------------------------------
// Texts of the integration, in English, French, German and Spanish (English
// fallback).
//
// The manifest carries its own labels; these are the texts the code writes at
// runtime: connection statuses, the result of the test button, the widget.
// German says "du", Spanish "usted", like Gladys. Model names are never
// translated.
// -----------------------------------------------------------------------------

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  // connection status and test action
  statusNoKey: {
    en: 'No Cohere API key: copy the trial key from dashboard.cohere.com/api-keys and paste it in the configuration.',
    fr: 'Pas de clé d’API Cohere : copiez la clé d’essai depuis dashboard.cohere.com/api-keys et collez-la dans la configuration.',
    de: 'Kein Cohere-API-Schlüssel: Kopiere den Testschlüssel von dashboard.cohere.com/api-keys und füge ihn in die Konfiguration ein.',
    es: 'No hay clave de API de Cohere: copie la clave de prueba desde dashboard.cohere.com/api-keys y péguela en la configuración.',
  },
  statusBadKey: {
    en: 'Cohere refused the API key (wrong, deleted or expired): check it on dashboard.cohere.com/api-keys.',
    fr: 'Cohere a refusé la clé d’API (fausse, supprimée ou expirée) : vérifiez-la sur dashboard.cohere.com/api-keys.',
    de: 'Cohere hat den API-Schlüssel abgelehnt (falsch, gelöscht oder abgelaufen): Prüfe ihn auf dashboard.cohere.com/api-keys.',
    es: 'Cohere ha rechazado la clave de API (errónea, eliminada o caducada): compruébela en dashboard.cohere.com/api-keys.',
  },
  statusBilling: {
    en: 'Cohere asks for a payment method or the billing limit of the key is reached: see Billing on dashboard.cohere.com.',
    fr: 'Cohere demande un moyen de paiement ou la limite de facturation de la clé est atteinte : voyez Billing sur dashboard.cohere.com.',
    de: 'Cohere verlangt eine Zahlungsmethode oder das Abrechnungslimit des Schlüssels ist erreicht: Siehe Billing auf dashboard.cohere.com.',
    es: 'Cohere pide un método de pago o se ha alcanzado el límite de facturación de la clave: vea Billing en dashboard.cohere.com.',
  },
  statusQuota: {
    en: 'The 1,000 calls of the month of the trial key are spent: wait for next month, or use a production key (paid).',
    fr: 'Les 1 000 appels du mois de la clé d’essai sont épuisés : attendez le mois prochain, ou passez à une clé de production (payante).',
    de: 'Die 1.000 Aufrufe des Monats des Testschlüssels sind verbraucht: Warte auf den nächsten Monat oder nutze einen Produktionsschlüssel (kostenpflichtig).',
    es: 'Se han agotado las 1000 llamadas del mes de la clave de prueba: espere al mes siguiente o use una clave de producción (de pago).',
  },
  statusNoModel: {
    en: '{model} is not a chat model of this Cohere key (wrong id or retired model): choose another model.',
    fr: '{model} n’est pas un modèle de chat de cette clé Cohere (identifiant faux ou modèle retiré) : choisissez un autre modèle.',
    de: '{model} ist kein Chat-Modell dieses Cohere-Schlüssels (falsche ID oder eingestelltes Modell): Wähle ein anderes Modell.',
    es: '{model} no es un modelo de chat de esta clave de Cohere (identificador erróneo o modelo retirado): elija otro modelo.',
  },
  statusNoCustom: {
    en: 'A model is set to “Other model” but the model id field is empty or invalid.',
    fr: 'Un modèle est réglé sur « Autre modèle » mais le champ de l’identifiant est vide ou invalide.',
    de: 'Ein Modell steht auf „Anderes Modell“, aber das Feld der Modell-ID ist leer oder ungültig.',
    es: 'Un modelo está en «Otro modelo» pero el campo del identificador está vacío o no es válido.',
  },
  statusDeprecated: {
    en: '{model} is deprecated: Cohere will retire it, choose a newer model.',
    fr: '{model} est déprécié : Cohere va le retirer, choisissez un modèle plus récent.',
    de: '{model} ist veraltet: Cohere wird es einstellen, wähle ein neueres Modell.',
    es: '{model} está obsoleto: Cohere lo retirará, elija un modelo más reciente.',
  },
  statusTrial: {
    en: 'Trial key: {limit} calls a month and 20 a minute per model, for personal, non-commercial use. Each chat message takes several calls.',
    fr: 'Clé d’essai : {limit} appels par mois et 20 par minute et par modèle, pour un usage personnel non commercial. Chaque message du chat prend plusieurs appels.',
    de: 'Testschlüssel: {limit} Aufrufe pro Monat und 20 pro Minute und Modell, für persönliche, nicht kommerzielle Nutzung. Jede Chat-Nachricht braucht mehrere Aufrufe.',
    es: 'Clave de prueba: {limit} llamadas al mes y 20 por minuto y modelo, para uso personal no comercial. Cada mensaje del chat usa varias llamadas.',
  },
  statusRateLimited: {
    en: 'Cohere rate limit reached (20 calls a minute per model with a trial key): try again in a minute.',
    fr: 'Limite de Cohere atteinte (20 appels par minute et par modèle avec une clé d’essai) : réessayez dans une minute.',
    de: 'Cohere-Limit erreicht (20 Aufrufe pro Minute und Modell mit einem Testschlüssel): Versuche es in einer Minute erneut.',
    es: 'Se ha alcanzado el límite de Cohere (20 llamadas por minuto y modelo con una clave de prueba): inténtelo dentro de un minuto.',
  },
  statusUnreachable: {
    en: 'Cannot reach api.cohere.com: check the internet access of Gladys.',
    fr: 'Impossible de joindre api.cohere.com : vérifiez l’accès Internet de Gladys.',
    de: 'api.cohere.com ist nicht erreichbar: Prüfe den Internetzugang von Gladys.',
    es: 'No se puede acceder a api.cohere.com: compruebe el acceso a Internet de Gladys.',
  },
  statusApiError: {
    en: 'Cohere error: {detail}',
    fr: 'Erreur de Cohere : {detail}',
    de: 'Cohere-Fehler: {detail}',
    es: 'Error de Cohere: {detail}',
  },
  statusInitFailed: {
    en: 'Initialization failed, check the integration logs.',
    fr: 'L’initialisation a échoué, consultez les journaux de l’intégration.',
    de: 'Die Initialisierung ist fehlgeschlagen, prüfe die Protokolle der Integration.',
    es: 'La inicialización ha fallado, consulte los registros de la integración.',
  },
  role_chat: { en: 'Chat', fr: 'Discussion', de: 'Chat', es: 'Chat' },
  role_router: { en: 'Router', fr: 'Routeur', de: 'Router', es: 'Enrutador' },
  testAnswered: {
    en: '{model} answered in {seconds} s.',
    fr: '{model} a répondu en {seconds} s.',
    de: '{model} hat in {seconds} s geantwortet.',
    es: '{model} ha respondido en {seconds} s.',
  },
  testCallsLeft: {
    en: 'About {left} of the {limit} calls of the month left (count of Gladys).',
    fr: 'Il reste environ {left} des {limit} appels du mois (décompte de Gladys).',
    de: 'Noch etwa {left} der {limit} Aufrufe des Monats (Zählung von Gladys).',
    es: 'Quedan unas {left} de las {limit} llamadas del mes (recuento de Gladys).',
  },

  // widget
  widgetNoKey: {
    en: 'No Cohere API key yet: add it in the configuration of the integration, then choose Cohere in Settings, Artificial Intelligence.',
    fr: 'Pas encore de clé d’API Cohere : ajoutez-la dans la configuration de l’intégration, puis choisissez Cohere dans Paramètres, Intelligence artificielle.',
    de: 'Noch kein Cohere-API-Schlüssel: Füge ihn in der Konfiguration der Integration hinzu und wähle dann Cohere unter Einstellungen, Künstliche Intelligenz.',
    es: 'Todavía no hay clave de API de Cohere: añádala en la configuración de la integración y luego elija Cohere en Ajustes, Inteligencia artificial.',
  },
  tileCallsMonth: {
    en: 'Month calls',
    fr: 'Appels du mois',
    de: 'Monatsaufrufe',
    es: 'Llamadas mes',
  },
  tileRequestsToday: {
    en: 'Requests today',
    fr: 'Appels du jour',
    de: 'Anfragen heute',
    es: 'Solicitudes hoy',
  },
  tileTokensToday: {
    en: 'Tokens today',
    fr: 'Jetons du jour',
    de: 'Tokens heute',
    es: 'Tokens hoy',
  },
  tileTokensMonth: {
    en: 'Month tokens',
    fr: 'Jetons du mois',
    de: 'Monats-Tokens',
    es: 'Tokens del mes',
  },
  tileErrorsToday: {
    en: 'Errors today',
    fr: 'Erreurs du jour',
    de: 'Fehler heute',
    es: 'Errores hoy',
  },
  chartTokensTitle: {
    en: 'Thousands of tokens per day',
    fr: 'Milliers de jetons par jour',
    de: 'Tausend Tokens pro Tag',
    es: 'Miles de tokens por día',
  },
  chartTokensSeries: { en: 'Tokens', fr: 'Jetons', de: 'Tokens', es: 'Tokens' },
  rowState: { en: 'Cohere', fr: 'Cohere', de: 'Cohere', es: 'Cohere' },
  stateOk: { en: 'Answering', fr: 'Répond', de: 'Antwortet', es: 'Responde' },
  stateNoKey: {
    en: 'No API key',
    fr: 'Pas de clé d’API',
    de: 'Kein API-Schlüssel',
    es: 'Sin clave de API',
  },
  stateFailing: {
    en: 'Failing since {time}',
    fr: 'En erreur depuis {time}',
    de: 'Fehler seit {time}',
    es: 'Con errores desde {time}',
  },
  rowModels: { en: 'Models', fr: 'Modèles', de: 'Modelle', es: 'Modelos' },
  rowLastRequest: {
    en: 'Last request',
    fr: 'Dernière requête',
    de: 'Letzte Anfrage',
    es: 'Última solicitud',
  },
  valueLastRequest: {
    en: '{use}, {ago}',
    fr: '{use}, {ago}',
    de: '{use}, {ago}',
    es: '{use}, {ago}',
  },
  valueLastRequestTime: {
    en: '{use}, {ago} ({seconds} s)',
    fr: '{use}, {ago} ({seconds} s)',
    de: '{use}, {ago} ({seconds} s)',
    es: '{use}, {ago} ({seconds} s)',
  },
  rowLastError: {
    en: 'Last error',
    fr: 'Dernière erreur',
    de: 'Letzter Fehler',
    es: 'Último error',
  },
  buttonDashboard: {
    en: 'Cohere dashboard',
    fr: 'Tableau Cohere',
    de: 'Cohere-Dashboard',
    es: 'Panel de Cohere',
  },
  use_chat: { en: 'chat', fr: 'discussion', de: 'Chat', es: 'chat' },
  use_router: { en: 'router', fr: 'routeur', de: 'Router', es: 'enrutador' },
  use_digest: {
    en: 'weekly digest',
    fr: 'résumé hebdo',
    de: 'Wochenrückblick',
    es: 'resumen semanal',
  },
  use_translate: { en: 'translation', fr: 'traduction', de: 'Übersetzung', es: 'traducción' },
  use_test: { en: 'test', fr: 'test', de: 'Test', es: 'prueba' },
  kind_auth: {
    en: 'key refused',
    fr: 'clé refusée',
    de: 'Schlüssel abgelehnt',
    es: 'clave rechazada',
  },
  kind_billing: {
    en: 'billing',
    fr: 'facturation',
    de: 'Abrechnung',
    es: 'facturación',
  },
  kind_quota: {
    en: 'month calls spent',
    fr: 'appels du mois épuisés',
    de: 'Monatsaufrufe verbraucht',
    es: 'llamadas mes agotadas',
  },
  kind_model: {
    en: 'model unavailable',
    fr: 'modèle indisponible',
    de: 'Modell nicht verfügbar',
    es: 'modelo no disponible',
  },
  kind_rate_limit: {
    en: 'rate limit',
    fr: 'limite par minute',
    de: 'Minutenlimit',
    es: 'límite por minuto',
  },
  kind_request: {
    en: 'request refused',
    fr: 'requête refusée',
    de: 'Anfrage abgelehnt',
    es: 'solicitud rechazada',
  },
  kind_server: {
    en: 'Cohere error',
    fr: 'erreur de Cohere',
    de: 'Cohere-Fehler',
    es: 'error de Cohere',
  },
  kind_unreachable: {
    en: 'unreachable',
    fr: 'injoignable',
    de: 'nicht erreichbar',
    es: 'inaccesible',
  },
  kind_timeout: { en: 'too slow', fr: 'trop lent', de: 'zu langsam', es: 'demasiado lento' },

  // durations
  never: { en: 'Never', fr: 'Jamais', de: 'Nie', es: 'Nunca' },
  justNow: { en: 'just now', fr: 'à l’instant', de: 'gerade eben', es: 'ahora mismo' },
  minutesAgo: {
    en: '{n} min ago',
    fr: 'il y a {n} min',
    de: 'vor {n} Min.',
    es: 'hace {n} min',
  },
  hoursAgo: { en: '{n} h ago', fr: 'il y a {n} h', de: 'vor {n} Std.', es: 'hace {n} h' },
  daysAgo: {
    en: '{n} days ago',
    fr: 'il y a {n} jours',
    de: 'vor {n} Tagen',
    es: 'hace {n} días',
  },
};

/**
 * @description Whether a value is a language of the integration.
 * @param {unknown} value - The value.
 * @returns {boolean} True for en, fr, de, es.
 */
function isLanguage(value) {
  return LANGUAGES.includes(value);
}

/**
 * @description A text in a language, with its values.
 * @param {string} key - A TEXTS key.
 * @param {string} language - The language (English when unknown).
 * @param {object} [values] - The values of the `{placeholders}`.
 * @returns {string} The text, the key itself when unknown.
 */
function t(key, language, values = {}) {
  const entry = TEXTS[key];
  if (!entry) {
    return key;
  }
  const template = entry[isLanguage(language) ? language : 'en'] ?? entry.en;
  return template.replace(/\{(\w+)\}/g, (whole, name) =>
    values[name] === undefined || values[name] === null ? '' : String(values[name]),
  );
}

/**
 * @description A text in the four languages.
 * @param {string|Function} key - A TEXTS key, or `(language) => text`.
 * @param {object|Function} [values] - The values, or `(language) => values`.
 * @returns {object} `{ en, fr, de, es }`.
 */
function all(key, values = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      typeof key === 'function'
        ? key(language)
        : t(key, language, typeof values === 'function' ? values(language) : values),
    ]),
  );
}

/**
 * @description How long ago an instant was: "just now", "12 min ago", "3 h ago".
 * @param {number} at - The instant, in ms (0: never).
 * @param {number} now - Now, in ms.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
function ago(at, now, language) {
  if (!at) {
    return t('never', language);
  }
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) {
    return t('justNow', language);
  }
  if (minutes < 60) {
    return t('minutesAgo', language, { n: minutes });
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 48) {
    return t('hoursAgo', language, { n: hours });
  }
  return t('daysAgo', language, { n: Math.floor(hours / 24) });
}

/**
 * @description A number in the format of a language.
 * @param {number} value - The number.
 * @param {string} language - The language.
 * @param {number} [decimals] - The decimals at most.
 * @returns {string} "12,5" in French.
 */
function formatNumber(value, language, decimals = 1) {
  if (!Number.isFinite(value)) {
    return '–';
  }
  return new Intl.NumberFormat(isLanguage(language) ? language : 'en', {
    maximumFractionDigits: decimals,
  }).format(value);
}

export { LANGUAGES, TEXTS, isLanguage, t, all, ago, formatNumber };
