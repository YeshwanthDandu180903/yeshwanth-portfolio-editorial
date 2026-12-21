document.addEventListener('DOMContentLoaded', () => {
    const chatToggle = document.getElementById('chat-toggle');
    const chatWindow = document.getElementById('chat-window');
    const chatMessages = document.getElementById('chat-messages');
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('chat-send-btn');
    const chatIcon = document.getElementById('chat-icon');
    const expandBtn = document.getElementById('chat-expand-btn');
    const closeBtn = document.getElementById('chat-close-btn');
    const statusDot = document.getElementById('chat-status-dot');
    const statusText = document.getElementById('chat-status-text');

    if (!chatToggle || !chatWindow || !chatMessages || !chatInput || !sendBtn) return;

    let isChatOpen = false;
    let isExpanded = false;
    let isSending = false;
    let lastHealthCheck = 0;

    const CONTACT_EMAIL = 'yeshwanthdandu2003@gmail.com';
    const CHAT_TIMEOUT_MS = 25000;
    const HEALTH_TIMEOUT_MS = 8000;
    const HEALTH_TTL_MS = 60000;

    const API_URL = (typeof getApiUrl === 'function')
        ? getApiUrl('/chat')
        : 'http://127.0.0.1:8000/chat';
    const HEALTH_URL = (typeof getApiUrl === 'function')
        ? getApiUrl('/health')
        : 'http://127.0.0.1:8000/health';
    const ROOT_URL = (typeof getApiUrl === 'function')
        ? getApiUrl('/')
        : 'http://127.0.0.1:8000/';

    const FALLBACK_ENTRIES = [
        {
            match: ['chatplug'],
            answer: '"ChatPlug" is a client-deployed multi-tenant RAG platform (Mar–June 2026) built with BGE embeddings, Qdrant tenant-isolated vector search, cross-encoder reranking, Redis caching, PostgreSQL/Supabase, Groq LLMs, Docker, and AWS EC2. Yeshwanth also built "ChatPlug WhatsApp SaaS" using Meta WhatsApp Cloud API, a Go webhook worker, HMAC-SHA256 verification, Next.js, and Express.js.'
        },
        {
            match: ['fitflix'],
            answer: '"Fitflix" is a multi-branch fitness, telehealth, and operations platform LIVE on Android, iOS, and Web (Apr–Nov 2026). It uses Bun, Express.js, TypeScript, MongoDB on AWS EC2, AWS S3, ZegoCloud video, a Next.js front-desk dashboard with Socket.IO SLA alerts, and a Flutter mobile app with Riverpod, Drift SQLite offline sync, and Firebase.'
        },
        {
            match: ['swayammail', 'swayam'],
            answer: '"SwayamMail" is a multi-tenant India-first email automation platform (2026) for OTP, transactional emails, and campaigns. Stack: TypeScript, Node.js, Express.js, a Go worker, Next.js, Supabase, PostgreSQL, AWS SES/SQS/SNS, HMAC-SHA256 webhooks, Docker, and AWS EC2.'
        },
        {
            match: ['cafe pos', 'chapter 5', 'pos', 'floor management'],
            answer: '"Cafe POS & Floor Management System" (Chapter 5 Cafe, on-premise client deployment, 2026) features 7 role-based live staff interfaces, guest QR ordering, server-side ESC/POS thermal printing with auto IP recovery, and MySQL ACID billing, deployed with Docker, Caddy, and Cloudflare Tunnel.'
        },
        {
            match: ['brain tumor', 'mri', 'efficientnet'],
            answer: '"Brain Tumor Classification" (Jan–Feb 2026) fine-tunes EfficientNet-B2 across 7,000+ MRI scans (4 classes) with 98% test accuracy, served via Flask with TensorFlow/Keras and automated ReportLab PDF reports.'
        },
        {
            match: ['docuquery'],
            answer: '"DocuQuery" (2025) is a RAG document Q&A system with page citations built using Python, LangChain, FAISS, BGE Embeddings, and Gradio.'
        },
        {
            match: ['movie', 'recommender', 'recommendation'],
            answer: '"MLOps Movie Recommendation System" (Dec 2025–Jan 2026) is a TF-IDF cosine-similarity recommender deployed with Python, Scikit-learn, Flask, MongoDB, AWS S3, Docker, and REST APIs.'
        },
        {
            match: ['fit for', 'ai engineer', 'suitable', 'role', 'hire', 'strong'],
            answer: 'Yes — Yeshwanth is a strong fit for AI Engineer and Full-Stack roles. He built "ChatPlug" (client-deployed multi-tenant RAG SaaS), "ChatPlug WhatsApp SaaS" with RAG auto-replies, "Fitflix" (live on Android, iOS, and Web), and a "Brain Tumor Classification" model achieving 98% accuracy on 7,000+ MRI scans.'
        },
        {
            match: ['skill', 'tech stack', 'stack', 'language', 'framework'],
            answer: 'Languages: Python, TypeScript, Go, SQL, Dart, JavaScript. GenAI/ML: Multi-Tenant RAG, LangChain, LangGraph, Qdrant, FAISS, BGE Embeddings, Groq, TensorFlow, PyTorch, Scikit-learn. Backend/Mobile/Cloud: FastAPI, Node.js, Express.js, Bun, Next.js, React, Flutter, AWS (EC2/S3/SES/SQS/SNS), Docker, PostgreSQL, MongoDB, MySQL, Redis, Supabase.'
        },
        {
            match: ['experience', 'yugaas', 'makri', 'work', 'intern'],
            answer: 'Yeshwanth is an AI Engineer & Software Developer at "Yugaas" (Hyderabad, Mar 2026–Present), building production RAG and full-stack systems. Previously, he was a Data Analysis Intern at "Makri Solutions Pvt Ltd" (May–June 2024), analyzing health survey data across 21M+ individuals with Python and Power BI.'
        },
        {
            match: ['education', 'degree', 'college', 'iare', 'cgpa', 'diploma'],
            answer: 'B.Tech in CSE (Data Science) from Institute of Aeronautical Engineering (IARE), Hyderabad (graduated Apr 2026, CGPA 8.07/10); Diploma in EEE from J N Govt. Polytechnic (Apr 2023, GPA 8.41/10).'
        },
        {
            match: ['certif', 'oracle', 'course'],
            answer: 'Certifications include Oracle AI Vector Search Professional (1Z0-184-25), Oracle Cloud Infrastructure 2025 Generative AI Professional, LLM Engineering: Master AI, LLMs & Agents, and the Forage GenAI Powered Data Analytics simulation.'
        },
        {
            match: ['contact', 'email', 'phone', 'reach', 'linkedin', 'github'],
            answer: 'You can reach Yeshwanth at yeshwanthdandu2003@gmail.com, +91 9346121267, github.com/YeshwanthDandu180903, or linkedin.com/in/yeshwanthdandu.'
        }
    ];

    const LEGACY_ERROR_PATTERNS = [
        /error interacting with the ai/i,
        /i'm encountering an error/i,
        /error:\s*rag agent is not active/i,
        /model_not_found/i,
        /invalid_request_error/i,
        /error code:\s*(4\d\d|5\d\d)/i,
        /does not exist or you do not have access/i
    ];

    function setStatus(state, label) {
        if (statusDot) {
            statusDot.classList.remove('waking', 'offline');
            if (state === 'waking' || state === 'offline') {
                statusDot.classList.add(state);
            }
        }
        if (statusText) {
            statusText.textContent = label;
        }
    }

    function findFallbackAnswer(query) {
        const lower = String(query || '').toLowerCase();
        const hit = FALLBACK_ENTRIES.find((entry) =>
            entry.match.some((keyword) => lower.includes(keyword))
        );
        return hit ? hit.answer : null;
    }

    function isLegacyErrorResponse(text) {
        if (!text) return false;
        const value = String(text);
        return LEGACY_ERROR_PATTERNS.some((pattern) => pattern.test(value));
    }

    async function fetchWithTimeout(url, options, timeoutMs) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetch(url, { ...options, signal: controller.signal });
        } finally {
            clearTimeout(timer);
        }
    }

    async function checkBackendHealth(force = false) {
        const now = Date.now();
        if (!force && now - lastHealthCheck < HEALTH_TTL_MS) return;
        lastHealthCheck = now;

        setStatus('waking', 'RAG Assistant · Connecting…');

        try {
            let res = await fetchWithTimeout(HEALTH_URL, { method: 'GET' }, HEALTH_TIMEOUT_MS);
            if (res.status === 404) {
                // Backwards compatibility with older backend deployments without /health
                res = await fetchWithTimeout(ROOT_URL, { method: 'GET' }, HEALTH_TIMEOUT_MS);
            }

            if (!res.ok) {
                setStatus('offline', 'RAG Assistant · Quick Mode');
                return;
            }

            const data = await res.json().catch(() => ({}));
            if (data.agent_ready === false) {
                setStatus('offline', 'RAG Assistant · Quick Mode');
                return;
            }

            setStatus('online', 'RAG Assistant · Online');
        } catch (err) {
            console.warn('Backend health check unavailable:', err);
            setStatus('offline', 'RAG Assistant · Quick Mode');
        }
    }

    function setChatOpen(open) {
        isChatOpen = open;
        chatWindow.classList.toggle('active', open);
        chatToggle.classList.toggle('opened', open);
        chatToggle.setAttribute('aria-expanded', String(open));

        if (chatIcon) {
            chatIcon.className = open ? 'fas fa-times' : 'fas fa-comments';
        }

        if (open) {
            checkBackendHealth();
            setTimeout(() => chatInput.focus(), 120);
        } else if (isExpanded) {
            toggleExpand();
        }
    }

    function toggleExpand() {
        isExpanded = !isExpanded;
        chatWindow.classList.toggle('expanded', isExpanded);
        if (expandBtn) {
            const icon = expandBtn.querySelector('i');
            if (icon) {
                icon.className = isExpanded ? 'fas fa-compress-alt' : 'fas fa-expand-alt';
            }
            expandBtn.setAttribute('aria-label', isExpanded ? 'Collapse chat' : 'Expand chat');
        }
    }

    function appendSafeLines(container, text) {
        const lines = String(text || '').split('\n');
        lines.forEach((line, idx) => {
            if (idx > 0) container.appendChild(document.createElement('br'));
            container.appendChild(document.createTextNode(line));
        });
    }

    function addMessage(text, sender) {
        const messageDiv = document.createElement('div');
        messageDiv.classList.add('chat-msg', sender);
        appendSafeLines(messageDiv, text);
        chatMessages.appendChild(messageDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function addFallbackOrErrorMessage({ query, fallbackAnswer, reasonMessage }) {
        const messageDiv = document.createElement('div');
        messageDiv.classList.add('chat-msg', 'bot', fallbackAnswer ? 'chat-msg-fallback' : 'chat-msg-error');

        if (fallbackAnswer) {
            appendSafeLines(messageDiv, fallbackAnswer);
            const note = document.createElement('span');
            note.className = 'chat-msg-note';
            note.textContent = reasonMessage || 'Live AI is temporarily unavailable — showing a quick summary from Yeshwanth\'s portfolio.';
            messageDiv.appendChild(note);
        } else {
            appendSafeLines(
                messageDiv,
                reasonMessage || 'Sorry, the live AI assistant is temporarily unavailable right now. Please retry in a moment or reach out directly.'
            );
        }

        const actions = document.createElement('div');
        actions.className = 'chat-msg-actions';

        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'chat-retry-btn';
        retryBtn.textContent = 'Retry';
        retryBtn.addEventListener('click', () => {
            sendMessage(query, { isRetry: true });
        });
        actions.appendChild(retryBtn);

        const emailLink = document.createElement('a');
        emailLink.className = 'chat-inline-link';
        emailLink.href = `mailto:${CONTACT_EMAIL}`;
        emailLink.textContent = CONTACT_EMAIL;
        actions.appendChild(emailLink);

        messageDiv.appendChild(actions);
        chatMessages.appendChild(messageDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function showTyping() {
        removeTyping();
        const typingDiv = document.createElement('div');
        typingDiv.id = 'chat-typing-indicator';
        typingDiv.className = 'chat-msg bot chat-typing';
        typingDiv.innerHTML = '<span></span><span></span><span></span>';
        chatMessages.appendChild(typingDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function removeTyping() {
        const existing = document.getElementById('chat-typing-indicator');
        if (existing) existing.remove();
    }

    async function sendMessage(presetText, options = {}) {
        if (isSending) return;

        const userText = (typeof presetText === 'string' ? presetText : chatInput.value).trim();
        if (!userText) return;

        isSending = true;
        if (!options.isRetry) {
            addMessage(userText, 'user');
        }
        chatInput.value = '';
        chatInput.disabled = true;
        sendBtn.disabled = true;
        showTyping();

        try {
            const response = await fetchWithTimeout(
                API_URL,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ message: userText })
                },
                CHAT_TIMEOUT_MS
            );

            const data = await response.json().catch(() => ({}));
            removeTyping();

            if (!response.ok) {
                const apiReason = data && data.message
                    ? data.message
                    : (response.status === 429
                        ? 'The AI assistant is temporarily busy due to high demand.'
                        : 'The live AI assistant is temporarily unavailable.');

                setStatus('offline', 'RAG Assistant · Quick Mode');
                addFallbackOrErrorMessage({
                    query: userText,
                    fallbackAnswer: findFallbackAnswer(userText),
                    reasonMessage: apiReason
                });
                return;
            }

            const reply = data && typeof data.response === 'string' ? data.response.trim() : '';

            if (!reply || isLegacyErrorResponse(reply)) {
                console.warn('Suppressed backend error response:', reply);
                setStatus('offline', 'RAG Assistant · Quick Mode');
                addFallbackOrErrorMessage({
                    query: userText,
                    fallbackAnswer: findFallbackAnswer(userText),
                    reasonMessage: findFallbackAnswer(userText)
                        ? 'Live AI is temporarily unavailable — showing a quick summary from Yeshwanth\'s portfolio.'
                        : 'The live AI assistant is temporarily unavailable right now. Please try again shortly.'
                });
                return;
            }

            setStatus('online', 'RAG Assistant · Online');
            addMessage(reply, 'bot');
        } catch (error) {
            console.error('Chat error:', error);
            removeTyping();
            setStatus('offline', 'RAG Assistant · Quick Mode');

            const isTimeout = error && error.name === 'AbortError';
            const fallbackAnswer = findFallbackAnswer(userText);
            const reasonMessage = isTimeout
                ? (fallbackAnswer
                    ? 'Live AI took too long to wake up — showing a quick summary from Yeshwanth\'s portfolio.'
                    : 'The AI server took too long to respond (it may be waking up). Please retry in a few seconds.')
                : (fallbackAnswer
                    ? 'Unable to reach the live AI right now — showing a quick summary from Yeshwanth\'s portfolio.'
                    : 'Unable to reach the AI backend right now. Please retry in a moment or email Yeshwanth directly.');

            addFallbackOrErrorMessage({
                query: userText,
                fallbackAnswer,
                reasonMessage
            });
        } finally {
            isSending = false;
            chatInput.disabled = false;
            sendBtn.disabled = false;
            chatInput.focus();
        }
    }

    chatToggle.addEventListener('click', () => setChatOpen(!isChatOpen));
    if (closeBtn) closeBtn.addEventListener('click', () => setChatOpen(false));
    if (expandBtn) expandBtn.addEventListener('click', toggleExpand);
    sendBtn.addEventListener('click', () => sendMessage());

    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && isChatOpen) {
            setChatOpen(false);
        }
    });

    document.querySelectorAll('.chat-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
            sendMessage(chip.textContent.trim());
        });
    });
});
