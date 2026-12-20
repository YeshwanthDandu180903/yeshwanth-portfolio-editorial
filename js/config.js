const CONFIG = {
    // Development URL (Localhost)
    // API_URL: 'http://127.0.0.1:8000'

    // Production URL (Hugging Face Spaces)
    API_URL: 'https://yeshu1809-portfolio-backend.hf.space'
};

// Helper to build full backend endpoint URL
const getApiUrl = (endpoint) => {
    const base = CONFIG.API_URL.replace(/\/$/, '');
    const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    return `${base}${path}`;
};
