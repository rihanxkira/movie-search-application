const API_BASE_URL = "https://www.omdbapi.com/";
const FAVORITES_STORAGE_KEY = "reelgood-favorites";
const API_KEY_STORAGE_KEY = "reelgood-omdb-api-key";
const RESULTS_PER_PAGE = 10;
const SEARCH_DEBOUNCE_MS = 400;

const elements = {
  apiKey: document.querySelector("#api-key"),
  apiKeyFeedback: document.querySelector("#api-key-feedback"),
  apiKeyForm: document.querySelector("#api-key-form"),
  dialog: document.querySelector("#movie-dialog"),
  dialogClose: document.querySelector("#dialog-close"),
  dialogContent: document.querySelector("#dialog-content"),
  emptyCopy: document.querySelector("#empty-copy"),
  emptyState: document.querySelector("#empty-state"),
  emptyTitle: document.querySelector("#empty-title"),
  favoriteCount: document.querySelector("#favorite-count"),
  favoritesToggle: document.querySelector("#favorites-toggle"),
  grid: document.querySelector("#movie-grid"),
  nextPage: document.querySelector("#next-page"),
  pageIndicator: document.querySelector("#page-indicator"),
  pagination: document.querySelector("#pagination"),
  previousPage: document.querySelector("#previous-page"),
  resultsKicker: document.querySelector("#results-kicker"),
  resultsTitle: document.querySelector("#results-title"),
  resultsTotal: document.querySelector("#results-total"),
  searchForm: document.querySelector("#search-form"),
  searchInput: document.querySelector("#search-input"),
  status: document.querySelector("#status-message")
};

let apiKey = "";
let favorites = loadFavorites();
let activeFavorites = false;
let currentPage = 1;
let totalPages = 0;
let totalResults = 0;
let searchTimer;
let searchRequestId = 0;
let detailsRequestId = 0;

try {
  apiKey = localStorage.getItem(API_KEY_STORAGE_KEY) || "";
  elements.apiKey.value = apiKey;
} catch {
  elements.apiKeyFeedback.textContent = "Browser storage is unavailable. Enter your key again for this session.";
}

renderFavoritesCount();
showEmptyState("The good stuff is out there.", "Search for a movie or show and let the next watchlist addition find you.");

elements.apiKeyForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const nextApiKey = elements.apiKey.value.trim();
  if (!nextApiKey) return;

  try {
    localStorage.setItem(API_KEY_STORAGE_KEY, nextApiKey);
    apiKey = nextApiKey;
    elements.apiKeyFeedback.textContent = "API key saved in this browser.";
  } catch {
    apiKey = nextApiKey;
    elements.apiKeyFeedback.textContent = "Could not save the key in browser storage; it will work for this session only.";
  }
});

elements.searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  clearTimeout(searchTimer);
  searchMovies(1);
});

elements.searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  activeFavorites = false;
  elements.favoritesToggle.setAttribute("aria-pressed", "false");
  currentPage = 1;
  const query = elements.searchInput.value.trim();
  if (!query) {
    searchRequestId += 1;
    elements.status.textContent = "";
    elements.resultsTitle.textContent = "Ready when you are";
    elements.resultsTotal.textContent = "";
    showEmptyState("The good stuff is out there.", "Search for a movie or show and let the next watchlist addition find you.");
    return;
  }
  searchTimer = setTimeout(() => searchMovies(1), SEARCH_DEBOUNCE_MS);
});

document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => {
    elements.searchInput.value = button.dataset.query;
    activeFavorites = false;
    elements.favoritesToggle.setAttribute("aria-pressed", "false");
    searchMovies(1);
  });
});

elements.favoritesToggle.addEventListener("click", () => {
  activeFavorites = !activeFavorites;
  elements.favoritesToggle.setAttribute("aria-pressed", String(activeFavorites));
  currentPage = 1;
  if (activeFavorites) {
    searchRequestId += 1;
    clearTimeout(searchTimer);
    renderFavorites();
  } else {
    elements.searchInput.value = "";
    elements.resultsTitle.textContent = "Ready when you are";
    elements.resultsKicker.textContent = "THE COLLECTION";
    elements.resultsTotal.textContent = "";
    elements.status.textContent = "";
    showEmptyState("The good stuff is out there.", "Search for a movie or show and let the next watchlist addition find you.");
  }
});

elements.previousPage.addEventListener("click", () => {
  if (currentPage > 1) {
    if (activeFavorites) renderFavorites(currentPage - 1);
    else searchMovies(currentPage - 1);
  }
});

elements.nextPage.addEventListener("click", () => {
  if (currentPage < totalPages) {
    if (activeFavorites) renderFavorites(currentPage + 1);
    else searchMovies(currentPage + 1);
  }
});

elements.grid.addEventListener("click", (event) => {
  const favoriteButton = event.target.closest(".favorite-button");
  if (favoriteButton) {
    event.stopPropagation();
    toggleFavorite(JSON.parse(favoriteButton.dataset.movie));
    if (activeFavorites) renderFavorites(currentPage);
    else renderMovies(getCurrentMovies());
    return;
  }
  const movieButton = event.target.closest(".movie-open");
  if (movieButton) openMovieDetails(movieButton.dataset.imdbId);
});

elements.dialogClose.addEventListener("click", () => elements.dialog.close());
elements.dialog.addEventListener("click", (event) => {
  if (event.target === elements.dialog) elements.dialog.close();
});

let currentMovies = [];

async function searchMovies(page) {
  const query = elements.searchInput.value.trim();
  if (!query) {
    showMessage("Enter a movie or show title to start searching.", true);
    elements.searchInput.focus();
    return;
  }
  if (!apiKey) {
    document.querySelector("#api-settings").open = true;
    showMessage("Add your OMDb API key above to search. You can get a free key from omdbapi.com.", true);
    return;
  }

  activeFavorites = false;
  elements.favoritesToggle.setAttribute("aria-pressed", "false");
  currentPage = page;
  const requestId = ++searchRequestId;
  setLoading(true, `Searching for “${query}”...`);

  try {
    const url = new URL(API_BASE_URL);
    url.search = new URLSearchParams({ apikey: apiKey, s: query, page: String(page) }).toString();
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Movie search failed (HTTP ${response.status}). Please try again.`);
    const data = await response.json();
    if (requestId !== searchRequestId) return;
    if (data.Response === "False") {
      currentMovies = [];
      totalPages = 0;
      totalResults = 0;
      const noMatches = data.Error === "Movie not found!";
      elements.resultsTitle.textContent = noMatches ? "No matches this time" : "Search could not be completed";
      elements.resultsTotal.textContent = "";
      elements.resultsKicker.textContent = "SEARCH RESULTS";
      showEmptyState(noMatches ? "No titles found." : "Check your API key.", noMatches ? "Try another title or check the spelling." : data.Error);
      showMessage(noMatches ? "" : data.Error, !noMatches);
      return;
    }

    currentMovies = data.Search || [];
    totalResults = Number(data.totalResults) || 0;
    totalPages = Math.ceil(totalResults / RESULTS_PER_PAGE);
    elements.resultsTitle.textContent = `Results for “${query}”`;
    elements.resultsKicker.textContent = "SEARCH RESULTS";
    elements.resultsTotal.textContent = `${totalResults.toLocaleString()} titles`;
    showMessage("", false);
    renderMovies(currentMovies);
    updatePagination();
  } catch (error) {
    if (requestId !== searchRequestId) return;
    currentMovies = [];
    elements.resultsTotal.textContent = "";
    showEmptyState("Something went wrong.", "Check your connection and API key, then try searching again.");
    showMessage(error.message || "Could not reach OMDb. Please try again.", true);
  }
}

function renderMovies(movies) {
  elements.grid.replaceChildren(...movies.map(createMovieCard));
  elements.emptyState.hidden = movies.length > 0;
  elements.grid.hidden = movies.length === 0;
  elements.pagination.hidden = movies.length === 0 || totalPages < 2;
  updatePagination();
}

function createMovieCard(movie) {
  const card = document.createElement("article");
  card.className = "movie-card";
  const movieButton = document.createElement("button");
  movieButton.className = "movie-open";
  movieButton.type = "button";
  movieButton.setAttribute("aria-label", `View details for ${movie.Title}, ${movie.Year}`);
  movieButton.dataset.imdbId = movie.imdbID;

  const poster = document.createElement("div");
  poster.className = "poster-wrap";
  if (isValidPoster(movie.Poster)) {
    const image = document.createElement("img");
    image.src = movie.Poster;
    image.alt = `${movie.Title} poster`;
    image.loading = "lazy";
    image.onerror = () => {
      poster.replaceChildren(createPosterPlaceholder());
    };
    poster.append(image);
  } else {
    poster.append(createPosterPlaceholder());
  }

  const favoriteButton = document.createElement("button");
  favoriteButton.className = "favorite-button";
  favoriteButton.type = "button";
  favoriteButton.setAttribute("aria-label", isFavorite(movie.imdbID) ? "Remove from favorites" : "Add to favorites");
  favoriteButton.setAttribute("aria-pressed", String(isFavorite(movie.imdbID)));
  favoriteButton.dataset.movie = JSON.stringify(movie);
  favoriteButton.innerHTML = heartIcon();

  const title = document.createElement("h3");
  title.className = "movie-title";
  title.textContent = movie.Title;
  const meta = document.createElement("div");
  meta.className = "movie-meta";
  meta.append(makeText("span", movie.Year), makeText("span", movie.Type));
  movieButton.append(poster, title, meta);
  card.append(movieButton, favoriteButton);
  return card;
}

function renderFavorites(page) {
  const total = favorites.length;
  totalPages = Math.ceil(total / RESULTS_PER_PAGE);
  currentPage = Math.min(page || 1, Math.max(totalPages, 1));
  elements.resultsKicker.textContent = "YOUR WATCHLIST";
  elements.resultsTitle.textContent = "My favorites";
  elements.resultsTotal.textContent = `${total} ${total === 1 ? "title" : "titles"}`;
  elements.status.textContent = "";
  currentMovies = favorites.slice((currentPage - 1) * RESULTS_PER_PAGE, currentPage * RESULTS_PER_PAGE);
  renderMovies(currentMovies);
  if (!total) showEmptyState("Your favorites live here.", "Tap the heart on any movie or show to save it to your collection.");
}

function toggleFavorite(movie) {
  const existingIndex = favorites.findIndex((favorite) => favorite.imdbID === movie.imdbID);
  if (existingIndex >= 0) favorites.splice(existingIndex, 1);
  else favorites.unshift(movie);

  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
  } catch {
    showMessage("Could not save favorites in browser storage. Your changes will last for this session only.", true);
  }
  renderFavoritesCount();
}

async function openMovieDetails(imdbId) {
  if (!apiKey) {
    document.querySelector("#api-settings").open = true;
    showMessage("Add your OMDb API key above to view movie details.", true);
    return;
  }

  const requestId = ++detailsRequestId;
  elements.dialogContent.innerHTML = '<div class="dialog-loading"><span><span class="spinner"></span>Loading movie details...</span></div>';
  elements.dialog.showModal();
  try {
    const url = new URL(API_BASE_URL);
    url.search = new URLSearchParams({ apikey: apiKey, i: imdbId, plot: "full" }).toString();
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Movie details failed (HTTP ${response.status}).`);
    const movie = await response.json();
    if (requestId !== detailsRequestId) return;
    if (movie.Response === "False") throw new Error(movie.Error || "Movie details could not be found.");
    renderMovieDetails(movie);
  } catch (error) {
    if (requestId !== detailsRequestId) return;
    const message = document.createElement("p");
    message.className = "dialog-loading";
    message.setAttribute("role", "alert");
    message.textContent = error.message || "Could not load movie details.";
    elements.dialogContent.replaceChildren(message);
  }
}

function renderMovieDetails(movie) {
  const poster = document.createElement("div");
  poster.className = "dialog-poster";
  if (isValidPoster(movie.Poster)) {
    const image = document.createElement("img");
    image.src = movie.Poster;
    image.alt = `${movie.Title} poster`;
    image.onerror = () => poster.replaceChildren(createPosterPlaceholder());
    poster.append(image);
  } else {
    poster.append(createPosterPlaceholder());
  }

  const details = document.createElement("div");
  details.className = "dialog-details";
  const title = makeText("h2", movie.Title);
  title.id = "dialog-title";
  const meta = makeText("div", [movie.Year, movie.Rated, movie.Runtime].filter((value) => value && value !== "N/A").join("  ·  "));
  meta.className = "dialog-meta";
  const rating = document.createElement("div");
  rating.className = "dialog-rating";
  rating.innerHTML = starIcon();
  rating.append(document.createTextNode(` ${movie.imdbRating && movie.imdbRating !== "N/A" ? `${movie.imdbRating} / 10` : "Not rated"}`));
  details.append(title, meta, rating);

  if (movie.Plot && movie.Plot !== "N/A") {
    const plot = makeText("p", movie.Plot);
    plot.className = "dialog-plot";
    details.append(plot);
  }
  const ratingSources = (movie.Ratings || []).filter((item) => item.Value && item.Value !== "N/A");
  if (ratingSources.length) {
    details.append(makeText("strong", "Ratings"));
    const ratings = document.createElement("div");
    ratings.className = "dialog-ratings";
    ratingSources.forEach((item) => {
      const chip = makeText("span", `${item.Source}: ${item.Value}`);
      chip.className = "rating-chip";
      ratings.append(chip);
    });
    details.append(ratings);
  }
  [
    ["Genre", movie.Genre],
    ["Director", movie.Director],
    ["Cast", movie.Actors]
  ].forEach(([label, value]) => {
    if (value && value !== "N/A") {
      const row = document.createElement("p");
      row.className = "detail-row";
      const heading = makeText("strong", label);
      row.append(heading, document.createTextNode(value));
      details.append(row);
    }
  });

  const favoriteButton = document.createElement("button");
  favoriteButton.className = "button dialog-favorite";
  favoriteButton.type = "button";
  favoriteButton.innerHTML = `${heartIcon()} <span>${isFavorite(movie.imdbID) ? "Remove from favorites" : "Add to favorites"}</span>`;
  favoriteButton.addEventListener("click", () => {
    const searchMovie = {
      Title: movie.Title,
      Year: movie.Year,
      imdbID: movie.imdbID,
      Type: movie.Type,
      Poster: movie.Poster
    };
    toggleFavorite(searchMovie);
    const isSaved = isFavorite(movie.imdbID);
    favoriteButton.querySelector("span").textContent = isSaved ? "Remove from favorites" : "Add to favorites";
    if (activeFavorites) renderFavorites(currentPage);
    else renderMovies(currentMovies);
  });
  details.append(favoriteButton);
  elements.dialogContent.replaceChildren(poster, details);
}

function loadFavorites() {
  try {
    const stored = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error("Saved favorites must be a list.");
    return parsed.filter((movie) => movie && typeof movie.imdbID === "string" && typeof movie.Title === "string");
  } catch {
    elements.status.textContent = "Could not load saved favorites from browser storage.";
    elements.status.dataset.error = "true";
    return [];
  }
}

function getCurrentMovies() {
  return currentMovies;
}

function isFavorite(imdbId) {
  return favorites.some((movie) => movie.imdbID === imdbId);
}

function renderFavoritesCount() {
  elements.favoriteCount.textContent = String(favorites.length);
}

function updatePagination() {
  elements.pagination.hidden = currentMovies.length === 0 || totalPages < 2;
  elements.previousPage.disabled = currentPage <= 1;
  elements.nextPage.disabled = currentPage >= totalPages;
  elements.pageIndicator.textContent = `Page ${currentPage} of ${totalPages}`;
}

function setLoading(loading, message) {
  elements.grid.hidden = true;
  elements.emptyState.hidden = loading;
  elements.pagination.hidden = true;
  elements.resultsTotal.textContent = "";
  if (loading) {
    elements.emptyTitle.textContent = "Finding your next watch...";
    elements.emptyCopy.innerHTML = '<span class="spinner"></span>';
    showMessage(message, false);
  }
}

function showEmptyState(title, copy) {
  elements.grid.replaceChildren();
  elements.grid.hidden = true;
  elements.pagination.hidden = true;
  elements.emptyState.hidden = false;
  elements.emptyTitle.textContent = title;
  elements.emptyCopy.textContent = copy;
}

function showMessage(message, isError) {
  elements.status.textContent = message;
  elements.status.dataset.error = String(isError);
}

function isValidPoster(poster) {
  return typeof poster === "string" && poster !== "N/A" && /^https?:\/\//i.test(poster);
}

function createPosterPlaceholder() {
  const placeholder = document.createElement("div");
  placeholder.className = "poster-placeholder";
  placeholder.innerHTML = '<svg aria-hidden="true" viewBox="0 0 32 32"><rect x="4" y="5" width="24" height="22" rx="3"/><path d="m13 11 8 5-8 5z"/></svg>';
  return placeholder;
}

function makeText(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function heartIcon() {
  return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m12 20-1.4-1.27C5.6 14.2 2.3 11.2 2.3 7.5A5.2 5.2 0 0 1 7.5 2.3c1.7 0 3.3.8 4.5 2.1a6 6 0 0 1 4.5-2.1 5.2 5.2 0 0 1 5.2 5.2c0 3.7-3.3 6.7-8.3 11.2L12 20Z"/></svg>';
}

function starIcon() {
  return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m12 2.5 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5Z"/></svg>';
}
