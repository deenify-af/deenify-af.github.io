(() => {
  const defaultEndpoint = "https://claude-free-server.tail662a67.ts.net/v1";
  const endpointInput = document.querySelector("#endpointInput");
  const keyInput = document.querySelector("#apiKeyInput");
  const settingsDialog = document.querySelector("#settingsDialog");
  const settingsForm = document.querySelector("#settingsForm");
  const settingsError = document.querySelector("#settingsError");
  const connectionBadge = document.querySelector("#connectionBadge");
  const connectionText = document.querySelector("#connectionText");
  const promptInput = document.querySelector("#promptInput");
  const sendButton = document.querySelector("#sendButton");
  const modelLabel = document.querySelector("#modelLabel");
  const messagesPanel = document.querySelector("#messages");
  const emptyState = document.querySelector("#emptyState");

  let apiKey = "";
  let endpoint = localStorage.getItem("omniroute.endpoint") || defaultEndpoint;
  let models = [];
  let selectedModel = "";
  let messages = [];
  let busy = false;

  endpointInput.value = endpoint;
  document.querySelector("#settingsButton").addEventListener("click", openSettings);
  document.querySelector("#connectButton").addEventListener("click", openSettings);
  document.querySelector("#closeSettings").addEventListener("click", () => settingsDialog.close());
  promptInput.addEventListener("input", resizePrompt);
  promptInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });
  sendButton.addEventListener("click", sendMessage);
  settingsForm.addEventListener("submit", async event => {
    event.preventDefault();
    settingsError.hidden = true;
    const candidateEndpoint = endpointInput.value.trim().replace(/\/+$/, "");
    const candidateKey = keyInput.value.trim();
    if (!isValidEndpoint(candidateEndpoint)) {
      showSettingsError("Enter a valid HTTPS OmniRoute endpoint ending in /v1.");
      return;
    }
    if (!candidateKey) {
      showSettingsError("Paste your OmniRoute API key to connect.");
      return;
    }

    setBusy(true);
    try {
      const catalog = await fetchModels(candidateEndpoint, candidateKey);
      endpoint = candidateEndpoint;
      apiKey = candidateKey;
      models = catalog;
      selectedModel = catalog[0]?.id || "";
      localStorage.setItem("omniroute.endpoint", endpoint);
      keyInput.value = "";
      settingsDialog.close();
      updateConnectedState();
      if (!models.length) showToast("Connected, but no models are available.");
    } catch (error) {
      showSettingsError(error.message || "Could not connect to OmniRoute.");
    } finally {
      setBusy(false);
    }
  });

  function openSettings() {
    endpointInput.value = endpoint;
    settingsError.hidden = true;
    settingsDialog.showModal();
  }

  function isValidEndpoint(value) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" && parsed.hostname.length > 0 && /\/v1$/i.test(parsed.pathname);
    } catch { return false; }
  }

  async function request(path, body = undefined, base = endpoint, token = apiKey) {
    let response;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      response = await fetch(`${base.replace(/\/+$/, "")}/${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        cache: "no-store",
        signal: controller.signal
      });
    } catch (error) {
      if (error?.name === "AbortError") {
        throw new Error("OmniRoute did not respond within 20 seconds. Check the server route and try again.");
      }
      throw new Error("The server could not be reached from this browser. Check the tunnel and allow this web app’s origin in OmniRoute CORS settings.");
    } finally {
      window.clearTimeout(timeout);
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = payload?.error?.message || payload?.message || `OmniRoute returned HTTP ${response.status}.`;
      throw new Error(detail);
    }
    return payload;
  }

  async function fetchModels(base, token) {
    const payload = await request("models", undefined, base, token);
    if (!Array.isArray(payload.data)) throw new Error("OmniRoute returned an unexpected model list.");
    return payload.data.filter(model => model && model.id).sort((a, b) => a.id.localeCompare(b.id));
  }

  function updateConnectedState() {
    connectionBadge.classList.add("connected");
    connectionText.textContent = "Connected";
    promptInput.disabled = false;
    sendButton.disabled = !selectedModel;
    modelLabel.textContent = selectedModel ? `Model · ${selectedModel}` : "No model available";
    emptyState.hidden = true;
    messagesPanel.hidden = false;
    if (messages.length === 0) renderWelcome();
  }

  function renderWelcome() {
    const wrap = document.createElement("div");
    wrap.className = "message assistant";
    wrap.innerHTML = '<div class="avatar" aria-hidden="true">✦</div><div class="bubble">You’re connected. Choose a model below and ask away.</div>';
    messagesPanel.append(wrap);
    addModelPicker();
  }

  function addModelPicker() {
    if (!models.length) return;
    const previous = document.querySelector("#modelPicker");
    if (previous) previous.remove();
    const select = document.createElement("select");
    select.id = "modelPicker";
    select.className = "model-picker";
    select.setAttribute("aria-label", "Choose model");
    for (const model of models) {
      const option = document.createElement("option");
      option.value = model.id;
      option.textContent = model.name || model.id;
      select.append(option);
    }
    select.value = selectedModel;
    select.addEventListener("change", () => {
      selectedModel = select.value;
      modelLabel.textContent = `Model · ${selectedModel}`;
    });
    const holder = document.createElement("div");
    holder.className = "model-picker-row";
    holder.append(select);
    messagesPanel.prepend(holder);
  }

  async function sendMessage() {
    const content = promptInput.value.trim();
    if (!content || busy || !apiKey || !selectedModel) return;
    messages.push({ role: "user", content });
    appendBubble("user", content);
    promptInput.value = "";
    resizePrompt();
    const pending = appendTyping();
    setBusy(true);
    try {
      const payload = await request("chat/completions", {
        model: selectedModel,
        messages: messages.map(({ role, content: text }) => ({ role, content: text })),
        stream: false
      });
      const answer = payload?.choices?.[0]?.message?.content;
      if (typeof answer !== "string" || !answer.length) throw new Error("The model returned an empty response.");
      messages.push({ role: "assistant", content: answer });
      pending.remove();
      appendBubble("assistant", answer);
    } catch (error) {
      pending.remove();
      appendBubble("assistant", `I couldn’t complete that request. ${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  function appendBubble(role, content) {
    const row = document.createElement("div");
    row.className = `message ${role}`;
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = role === "user" ? "●" : "✦";
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = content;
    row.append(avatar, bubble);
    messagesPanel.append(row);
    messagesPanel.scrollTop = messagesPanel.scrollHeight;
  }

  function appendTyping() {
    const row = document.createElement("div");
    row.className = "message assistant typing";
    row.innerHTML = '<div class="avatar" aria-hidden="true">✦</div><div class="bubble"><i></i><i></i><i></i></div>';
    messagesPanel.append(row);
    messagesPanel.scrollTop = messagesPanel.scrollHeight;
    return row;
  }

  function showSettingsError(message) {
    settingsError.textContent = message;
    settingsError.hidden = false;
  }

  function setBusy(value) {
    busy = value;
    sendButton.disabled = value || !apiKey || !selectedModel;
    document.querySelector("#saveSettings").disabled = value;
    document.querySelector("#saveSettings").textContent = value ? "Connecting…" : "Connect securely →";
  }

  function resizePrompt() {
    promptInput.style.height = "auto";
    promptInput.style.height = `${Math.min(promptInput.scrollHeight, 140)}px`;
  }

  function showToast(message) {
    let toast = document.querySelector(".toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "toast";
      toast.setAttribute("role", "status");
      document.body.append(toast);
    }
    toast.textContent = message;
    toast.classList.add("visible");
    window.setTimeout(() => toast.classList.remove("visible"), 2800);
  }

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
  }
})();
