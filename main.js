const API_BASE = 'https://api.themoviedb.org/3';
const API_KEY = import.meta.env.VITE_TMDB_API_KEY;
const IMG_BASE = 'https://image.tmdb.org/t/p/w500';
const POSTER_PLACEHOLDER = 'https://via.placeholder.com/500x750?text=Sin+Imagen';

let currentPage = 1;
let totalPages = 1;
let currentQuery = '';
let searchTimeout = null;

// Elementos DOM
const moviesGrid = document.getElementById('moviesGrid');
const paginationContainer = document.getElementById('pagination');
const searchInput = document.getElementById('searchInput');
const suggestionsBox = document.getElementById('suggestionsBox');
const loadingSpinner = document.getElementById('loadingSpinner');
const resultsTitle = document.getElementById('resultsTitle');

// Verificar API Key
if (!API_KEY || API_KEY === 'aquí pon tu api key:' || API_KEY === '') {
    console.error('❌ API Key no configurada. Crea un archivo .env con VITE_TMDB_API_KEY=tu_key');
    resultsTitle.innerHTML = '<i class="bi bi-exclamation-triangle-fill text-danger me-2"></i>Error: API Key no configurada';
}

// Helper: Mostrar/ocultar loading
function setLoading(loading) {
    if (loading) {
        loadingSpinner.classList.remove('d-none');
    } else {
        loadingSpinner.classList.add('d-none');
    }
}

// Obtener películas (populares o búsqueda)
async function fetchMovies(page = 1, query = '') {
    setLoading(true);
    try {
        let url;
        if (query.trim() !== '') {
            url = `${API_BASE}/search/movie?api_key=${API_KEY}&language=es-ES&page=${page}&query=${encodeURIComponent(query)}`;
            resultsTitle.innerHTML = `<i class="bi bi-search me-2 text-warning"></i>Resultados para: "${query}"`;
        } else {
            url = `${API_BASE}/movie/popular?api_key=${API_KEY}&language=es-ES&page=${page}`;
            resultsTitle.innerHTML = `<i class="bi bi-star-fill text-warning me-2"></i>Películas Populares`;
        }
        
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Error ${response.status}: ${response.statusText}`);
        const data = await response.json();
        totalPages = Math.min(data.total_pages, 500); // límite TMDB
        return { movies: data.results, totalPages: data.total_pages };
    } catch (error) {
        console.error('Fetch error:', error);
        moviesGrid.innerHTML = `<div class="col-12 text-center py-5">
                                    <i class="bi bi-wifi-off display-1 text-secondary"></i>
                                    <h3 class="mt-3">Error al cargar películas</h3>
                                    <p class="text-muted">${error.message}</p>
                                    <button class="btn btn-warning mt-2" onclick="location.reload()">Reintentar</button>
                                </div>`;
        return { movies: [], totalPages: 0 };
    } finally {
        setLoading(false);
    }
}

// Renderizar tarjetas con Bootstrap grid
function renderMovies(movies) {
    if (!movies.length) {
        moviesGrid.innerHTML = `<div class="col-12 text-center py-5">
                                    <i class="bi bi-emoji-frown display-1 text-secondary"></i>
                                    <h3 class="mt-3">No se encontraron películas</h3>
                                    <p class="text-muted">Prueba con otro término de búsqueda</p>
                                </div>`;
        return;
    }

    const cardsHTML = movies.map(movie => {
        const posterUrl = movie.poster_path ? `${IMG_BASE}${movie.poster_path}` : POSTER_PLACEHOLDER;
        const title = movie.title || 'Sin título';
        const voteAverage = movie.vote_average ? movie.vote_average.toFixed(1) : 'N/A';
        const overview = movie.overview || 'Sinopsis no disponible.';
        
        return `
            <div class="col-lg-3 col-md-4 col-sm-6 col-12">
                <div class="movie-card h-100">
                    <img src="${posterUrl}" class="card-img-top" alt="${title}" loading="lazy" onerror="this.src='${POSTER_PLACEHOLDER}'">
                    <div class="card-body">
                        <h5 class="card-title">${escapeHtml(title)}</h5>
                        <div class="rating mb-2">
                            <i class="bi bi-star-fill"></i> ${voteAverage} / 10
                        </div>
                        <p class="synopsis">${escapeHtml(overview.length > 150 ? overview.substring(0, 150) + '...' : overview)}</p>
                    </div>
                </div>
            </div>
        `;
    }).join('');
    
    moviesGrid.innerHTML = cardsHTML;
}

// Escape básico para prevenir XSS
function escapeHtml(str) {
    return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    }).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, function(c) {
        return c;
    });
}

// Renderizar paginación
function renderPagination(current, total) {
    if (total <= 1) {
        paginationContainer.innerHTML = '';
        return;
    }
    
    let pages = [];
    const maxVisible = 5;
    let startPage = Math.max(1, current - Math.floor(maxVisible / 2));
    let endPage = Math.min(total, startPage + maxVisible - 1);
    if (endPage - startPage + 1 < maxVisible) startPage = Math.max(1, endPage - maxVisible + 1);
    
    // Botón anterior
    pages.push(`
        <li class="page-item ${current === 1 ? 'disabled' : ''}">
            <a class="page-link" href="#" data-page="${current - 1}" aria-label="Anterior">
                <i class="bi bi-chevron-left"></i>
            </a>
        </li>
    `);
    
    for (let i = startPage; i <= endPage; i++) {
        pages.push(`
            <li class="page-item ${i === current ? 'active' : ''}">
                <a class="page-link" href="#" data-page="${i}">${i}</a>
            </li>
        `);
    }
    
    // Botón siguiente
    pages.push(`
        <li class="page-item ${current === total ? 'disabled' : ''}">
            <a class="page-link" href="#" data-page="${current + 1}" aria-label="Siguiente">
                <i class="bi bi-chevron-right"></i>
            </a>
        </li>
    `);
    
    paginationContainer.innerHTML = pages.join('');
    
    // Agregar event listeners a los botones de paginación
    document.querySelectorAll('#pagination .page-link[data-page]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const newPage = parseInt(btn.dataset.page);
            if (!isNaN(newPage) && newPage >= 1 && newPage <= totalPages && newPage !== currentPage) {
                currentPage = newPage;
                loadAndRender();
            }
        });
    });
}

// Búsqueda dinámica con autocompletado (sugerencias)
async function fetchSuggestions(query) {
    if (!query.trim() || query.length < 2) {
        suggestionsBox.classList.add('d-none');
        return;
    }
    try {
        const url = `${API_BASE}/search/movie?api_key=${API_KEY}&language=es-ES&page=1&query=${encodeURIComponent(query)}`;
        const resp = await fetch(url);
        const data = await resp.json();
        const suggestions = data.results.slice(0, 5);
        if (suggestions.length === 0) {
            suggestionsBox.classList.add('d-none');
            return;
        }
        suggestionsBox.innerHTML = suggestions.map(movie => `
            <div class="suggestion-item" data-title="${escapeHtml(movie.title)}" data-id="${movie.id}">
                <i class="bi bi-camera-reels me-2 text-warning"></i> ${escapeHtml(movie.title)} (${movie.release_date?.slice(0,4) || '?'})
            </div>
        `).join('');
        suggestionsBox.classList.remove('d-none');
        
        // Eventos para sugerencias
        document.querySelectorAll('.suggestion-item').forEach(el => {
            el.addEventListener('click', () => {
                const title = el.getAttribute('data-title');
                if (title) {
                    searchInput.value = title;
                    currentQuery = title;
                    currentPage = 1;
                    loadAndRender();
                    suggestionsBox.classList.add('d-none');
                }
            });
        });
    } catch (error) {
        console.warn('Error en sugerencias:', error);
        suggestionsBox.classList.add('d-none');
    }
}

// Cargar datos según página y query actual
async function loadAndRender() {
    const { movies } = await fetchMovies(currentPage, currentQuery);
    renderMovies(movies);
    renderPagination(currentPage, totalPages);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Eventos: búsqueda con debounce y sugerencias
searchInput.addEventListener('input', (e) => {
    const query = e.target.value;
    currentQuery = query;
    currentPage = 1;
    
    if (searchTimeout) clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
        loadAndRender();
    }, 500);
    
    // Sugerencias automáticas mientras escribe
    if (query.trim().length >= 2) {
        fetchSuggestions(query);
    } else {
        suggestionsBox.classList.add('d-none');
    }
});

// Cerrar sugerencias al hacer clic fuera
document.addEventListener('click', (e) => {
    if (!searchInput.contains(e.target) && !suggestionsBox.contains(e.target)) {
        suggestionsBox.classList.add('d-none');
    }
});

// Inicializar app
async function init() {
    await loadAndRender();
}

init();