import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cfg = window.SELMA_CONFIG || {};
const configured = cfg.SUPABASE_URL?.startsWith("https://") && !cfg.SUPABASE_URL.includes("COLE_AQUI") && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes("COLE_AQUI");
const supabase = configured ? createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
const siteUrl = String(cfg.SITE_URL || "").replace(/\/$/, "");
const $ = (selector) => document.querySelector(selector);
const feedback = $("#feedback");
const setFeedback = (message = "", error = false) => { feedback.textContent = message; feedback.classList.toggle("error", error); };
const whatsappUrl = (message = "Olá, Selma! Gostaria de agendar um horário.") => `https://wa.me/${cfg.WHATSAPP_NUMBER || "5511916309080"}?text=${encodeURIComponent(message)}`;
document.querySelectorAll(".whatsapp-link").forEach((link) => link.href = whatsappUrl());
$("#current-year").textContent = new Date().getFullYear();
const menuButton = $("#menu-button"), mainNav = $("#main-nav");
menuButton.addEventListener("click", () => { const open = mainNav.classList.toggle("open"); menuButton.setAttribute("aria-expanded", String(open)); });
mainNav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => { mainNav.classList.remove("open"); menuButton.setAttribute("aria-expanded", "false"); }));

document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach((item) => item.classList.toggle("active", item === tab));
  $("#login-form").classList.toggle("hidden", tab.dataset.tab !== "login");
  $("#signup-form").classList.toggle("hidden", tab.dataset.tab !== "signup");
  setFeedback();
}));

if (!configured) $("#config-alert").classList.remove("hidden");

$("#signup-form").addEventListener("submit", async (event) => {
  event.preventDefault(); if (!supabase) return setFeedback("Configure o Supabase antes de criar uma conta.", true);
  if (location.protocol === "file:") return setFeedback("Abra o site pelo arquivo abrir-site.cmd para criar e confirmar sua conta.", true);
  const form = new FormData(event.currentTarget); setFeedback("Criando sua conta...");
  const redirectUrl = siteUrl || location.origin;
  const { data, error } = await supabase.auth.signUp({ email: form.get("email"), password: form.get("password"), options: { emailRedirectTo: redirectUrl, data: { full_name: form.get("name"), phone: form.get("phone") } } });
  if (error) return setFeedback(translateError(error.message), true);
  event.currentTarget.reset();
  setFeedback(data.session ? "Conta criada com sucesso!" : "Conta criada! Confirme pelo e-mail e mantenha a janela do servidor aberta.");
});

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault(); if (!supabase) return setFeedback("Configure o Supabase antes de entrar.", true);
  const form = new FormData(event.currentTarget); setFeedback("Entrando...");
  const { error } = await supabase.auth.signInWithPassword({ email: form.get("email"), password: form.get("password") });
  if (error) return setFeedback(translateError(error.message), true);
  event.currentTarget.reset(); setFeedback("Bem-vinda!");
});

$("#logout-button").addEventListener("click", async () => { await supabase?.auth.signOut(); setFeedback("Você saiu da sua conta."); });

$("#booking-form").addEventListener("submit", async (event) => {
  event.preventDefault(); if (!supabase) return;
  const form = new FormData(event.currentTarget);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return setFeedback("Entre na sua conta para agendar.", true);
  const startsAt = new Date(`${form.get("date")}T${form.get("time")}:00`);
  if (startsAt <= new Date()) return setFeedback("Escolha uma data e horário futuros.", true);
  setFeedback("Salvando seu horário...");
  const { data, error } = await supabase.from("appointments").insert({ user_id: user.id, service: form.get("service"), starts_at: startsAt.toISOString(), notes: form.get("notes") || null }).select().single();
  if (error) return setFeedback(error.code === "23505" ? "Esse horário já foi reservado. Escolha outro, por favor." : "Não foi possível salvar o horário. Tente novamente.", true);
  event.currentTarget.reset(); setMinDate(); await loadAppointments(); setFeedback("Horário salvo! Confirme agora pelo WhatsApp.");
  window.open(whatsappUrl(bookingMessage(data)), "_blank", "noopener");
});

function bookingMessage(item) { const date = new Date(item.starts_at).toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short" }); return `Olá, Selma! Salvei um agendamento pelo site.\n\nServiço: ${item.service}\nData: ${date}${item.notes ? `\nObservação: ${item.notes}` : ""}\n\nPode confirmar para mim?`; }
function translateError(message) { if (message.includes("Invalid login")) return "E-mail ou senha incorretos."; if (message.includes("already registered")) return "Este e-mail já está cadastrado."; if (message.includes("Password")) return "A senha precisa ter pelo menos 6 caracteres."; return "Não foi possível concluir. Confira os dados e tente novamente."; }
function setMinDate() { const input = $('#booking-form input[name="date"]'); input.min = new Date().toLocaleDateString("en-CA"); }

async function showSession(session) {
  const signedIn = Boolean(session?.user); $("#auth-view").classList.toggle("hidden", signedIn); $("#user-view").classList.toggle("hidden", !signedIn);
  if (!signedIn) { $("#appointments-list").innerHTML = '<p class="muted">Nenhum horário agendado.</p>'; return; }
  const { data: profile } = await supabase.from("clients").select("full_name").eq("id", session.user.id).maybeSingle();
  $("#user-name").textContent = profile?.full_name || session.user.email; await loadAppointments();
}

async function loadAppointments() {
  const { data, error } = await supabase.from("appointments").select("id,service,starts_at,notes,status").order("starts_at", { ascending: true });
  if (error) return setFeedback("Não foi possível carregar seus horários.", true);
  const list = $("#appointments-list");
  if (!data.length) return list.innerHTML = '<p class="muted">Nenhum horário agendado.</p>';
  list.innerHTML = data.map((item) => `<article class="appointment"><div><strong>${escapeHtml(item.service)}</strong><p>${new Date(item.starts_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} • ${escapeHtml(item.status)}</p></div><div class="appointment-actions"><a class="mini-button" target="_blank" rel="noopener" href="${whatsappUrl(bookingMessage(item))}">WhatsApp</a>${item.status === "pendente" ? `<button class="mini-button danger" data-cancel="${item.id}">Cancelar</button>` : ""}</div></article>`).join("");
  list.querySelectorAll("[data-cancel]").forEach((button) => button.addEventListener("click", () => cancelAppointment(button.dataset.cancel)));
}

async function cancelAppointment(id) { if (!confirm("Deseja cancelar este horário?")) return; const { error } = await supabase.from("appointments").update({ status: "cancelado" }).eq("id", id); if (error) return setFeedback("Não foi possível cancelar.", true); await loadAppointments(); setFeedback("Horário cancelado."); }
function escapeHtml(value = "") { const div = document.createElement("div"); div.textContent = value; return div.innerHTML; }

setMinDate();
if (supabase) { const { data: { session } } = await supabase.auth.getSession(); await showSession(session); supabase.auth.onAuthStateChange((_event, nextSession) => setTimeout(() => showSession(nextSession), 0)); }
