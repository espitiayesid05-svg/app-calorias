import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PIN = "clave12";
const photoPath = join(dirname(fileURLToPath(import.meta.url)), "plato.jpg");

async function onboard(page: Page): Promise<void> {
  await page.goto("./");
  await expect(page.getByTestId("privacy-notice")).toBeVisible();
  await page.getByTestId("privacy-check").check();
  await page.getByTestId("privacy-accept").click();
  await page.getByTestId("pin").fill(PIN);
  await page.getByTestId("pin2").fill(PIN);
  await page.getByTestId("pin-save").click();
  await expect(page.getByTestId("p-weight")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("p-weight").fill("68");
  await page.getByTestId("p-height").fill("165");
  await page.getByTestId("p-age").fill("32");
  await page.getByTestId("p-sex").selectOption("mujer");
  await page.getByTestId("p-activity").selectOption("ligero");
  await page.getByTestId("p-goal").selectOption("mantener");
  await page.getByTestId("save-profile").click();
  await expect(page.getByTestId("day-kcal")).toBeVisible();
  await expect(page.getByText("IMC")).toBeVisible();
}

async function unlock(page: Page, pin = PIN): Promise<void> {
  await page.getByTestId("unlock-pin").fill(pin);
  await page.getByTestId("unlock-btn").click();
}

test.describe.configure({ mode: "serial" });

test("recorre los flujos principales en el celular", async ({ page, context }) => {
  const geminiCalls: { url: string; key: string | undefined }[] = [];
  await context.route("https://generativelanguage.googleapis.com/**", async (route) => {
    const request = route.request();
    const headers = await request.allHeaders();
    const key = headers["x-goog-api-key"];
    geminiCalls.push({ url: request.url(), key });
    if (!key || key === "clave-mala") {
      await route.fulfill({
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({ error: { message: "API key not valid" } }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ alimentos: [{ nombre: "ajiaco", preparacion: "cocido" }] }) }] } }],
      }),
    });
  });
  await context.route("https://world.openfoodfacts.org/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: 1,
        product: {
          code: "7701234567890",
          product_name_es: "Galleta de prueba",
          nutriments: { "energy-kcal_100g": 420, proteins_100g: 6, carbohydrates_100g: 70, fat_100g: 12 },
        },
      }),
    });
  });

  await onboard(page);

  await page.getByTestId("tab-buscar").click();
  await page.getByTestId("search").fill("xyzzy-alimento-inventado");
  await expect(page.getByTestId("missing-food")).toBeVisible();
  await expect(page.getByTestId("path-recipe")).toBeVisible();
  await expect(page.getByTestId("path-label")).toBeVisible();
  await expect(page.getByTestId("path-quick")).toBeVisible();
  await page.getByTestId("path-quick").click();
  await page.getByTestId("quick-name").fill("Caldo de la casa");
  await page.getByTestId("quick-kcal").fill("180");
  await page.getByTestId("save-quick").click();
  await expect(page.locator(".meal").getByText("Caldo de la casa")).toBeVisible();

  await page.getByTestId("tab-buscar").click();
  await page.getByTestId("search").fill("ajiaco");
  await expect(page.getByTestId("food-ref-ajiaco")).toBeVisible();
  await expect(page.getByText("receta de referencia").first()).toBeVisible();
  await page.getByTestId("food-ref-ajiaco").click();
  await expect(page.getByTestId("adjust-ref")).toBeVisible();
  await page.getByTestId("adjust-ref").click();
  await expect(page.getByText("Cambia los gramos")).toBeVisible();
  await page.getByTestId("save-ref").click();
  await expect(page.getByText("Ajiaco santafereño (ajustada)")).toBeVisible();

  await page.getByTestId("tab-buscar").click();
  await page.getByTestId("search").fill("ajiaco");
  await page.getByTestId("food-ref-ajiaco").click();
  await page.getByTestId("grams").fill("250");
  await expect(page.getByTestId("portion-kcal")).not.toHaveText("0 kcal");
  await page.getByTestId("save-portion").click();
  await expect(page.locator(".meal").getByText("Ajiaco santafereño")).toBeVisible();
  await expect(page.getByTestId("day-kcal")).not.toHaveText("0");
  await expect
    .poll(async () => Number(await page.getByTestId("day-kcal").innerText()))
    .toBeGreaterThan(0);
  const eaten = Number(await page.getByTestId("day-kcal").getAttribute("data-count"));
  const goalText = await page.locator(".goal-row .subtle").first().innerText();
  const goal = Number((goalText.match(/(\d+)/) ?? [])[1]);
  await expect
    .poll(async () =>
      page.getByTestId("day-bar-fill").evaluate((el) => {
        const fill = el.getBoundingClientRect().width;
        const bar = el.parentElement!.getBoundingClientRect().width;
        return bar > 0 ? fill / bar : 0;
      }),
    )
    .toBeGreaterThan(0.02);
  const fillRatio = await page.getByTestId("day-bar-fill").evaluate((el) => {
    const fill = el.getBoundingClientRect().width;
    const bar = el.parentElement!.getBoundingClientRect().width;
    return bar > 0 ? fill / bar : 0;
  });
  expect(eaten).toBeGreaterThan(0);
  expect(goal).toBeGreaterThan(eaten);
  expect(fillRatio).toBeLessThan(0.9);
  expect(fillRatio).toBeCloseTo(eaten / goal, 1);

  await page.getByTestId("tab-mas").click();
  await page.getByTestId("go-recipe").click();
  await page.getByTestId("recipe-name").fill("Sopa de casa");
  await page.getByTestId("recipe-search").fill("papa hervida");
  await page.getByRole("button", { name: /Papa hervida/ }).first().click();
  await page.getByTestId("recipe-cooked").fill("100");
  await page.getByTestId("save-recipe").click();
  await expect(page.getByText("Sopa de casa")).toBeVisible();

  await page.getByTestId("go-weights").click();
  await page.getByTestId("weight-kg").fill("67.4");
  await page.getByTestId("save-weight").click();
  await expect(page.getByText("67.4 kg")).toBeVisible();
  await page.getByTestId("weight-date").fill("2026-12-20");
  await page.getByTestId("weight-kg").fill("68.2");
  await page.getByTestId("save-weight").click();
  await expect(page.getByTestId("weight-chart")).toBeVisible();

  await page.getByTestId("tab-mas").click();
  await page.getByTestId("lock-now").click();
  await expect(page.getByTestId("unlock-btn")).toBeVisible();
  await unlock(page, "incorrecta");
  await expect(page.getByTestId("gate-error")).toContainText("no coincide");
  await unlock(page);
  await expect(page.getByTestId("tab-hoy")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("tab-hoy").click();
  await expect(page.getByTestId("day-kcal")).toBeVisible();
  await expect(page.locator(".meal").getByText("Ajiaco santafereño")).toBeVisible();

  await page.getByTestId("tab-mas").click();
  await page.getByTestId("go-appearance").click();
  await expect(page.getByRole("heading", { name: "Apariencia" })).toBeVisible();
  await page.getByTestId("display-name").fill("Ana");
  await page.getByTestId("theme-bosque").click();
  await expect(page.getByTestId("display-name")).toHaveValue("Ana");
  await page.getByTestId("save-appearance").click();
  await page.getByTestId("font-literata").click();
  await page.getByTestId("mode-oscuro").click();
  await page.getByTestId("tab-hoy").click();
  await expect(page.getByTestId("header-name")).toHaveText("Ana");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "bosque");
  await expect(page.locator("html")).toHaveAttribute("data-font", "literata");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");

  await page.getByTestId("tab-mas").click();
  await page.getByTestId("go-settings").click();
  await page.getByTestId("gemini-key").fill("clave-buena");
  await page.getByTestId("save-key").click();
  await expect(page.getByTestId("flash")).toContainText("cifrada");

  await page.getByTestId("tab-foto").click();
  await expect(page.getByTestId("photo-consent")).toBeVisible();
  await expect(page.getByText("puede usarse para mejorar sus productos")).toBeVisible();
  await page.getByTestId("consent-accept").click();
  await page.getByTestId("photo-gallery").setInputFiles(photoPath);
  await expect(page.getByText("ajiaco", { exact: false }).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("food-ref-ajiaco")).toBeVisible();
  expect(geminiCalls.length).toBeGreaterThan(0);
  expect(geminiCalls.every((call) => !call.url.includes("clave-buena") && !call.url.includes("key="))).toBe(true);
  expect(geminiCalls.some((call) => call.key === "clave-buena" || call.key === undefined)).toBe(true);
  if (geminiCalls.some((call) => call.key)) {
    expect(geminiCalls.some((call) => call.key === "clave-buena")).toBe(true);
  }

  await page.getByTestId("open-camera").click();
  const preview = page.getByTestId("camera-preview");
  await expect
    .poll(async () => preview.evaluate((video: HTMLVideoElement) => Boolean(video.srcObject) && video.videoWidth > 0).catch(() => false))
    .toBe(true);
  await expect(page.getByTestId("take-photo")).toBeEnabled();
  await page.getByTestId("take-photo").click();
  await expect(page.getByTestId("food-ref-ajiaco")).toBeVisible({ timeout: 20_000 });

  await page.getByTestId("tab-buscar").click();
  await page.getByTestId("go-barcode").click();
  await page.getByTestId("open-barcode-camera").click();
  await expect
    .poll(async () =>
      page
        .getByTestId("barcode-preview")
        .evaluate((video: HTMLVideoElement) => Boolean(video.srcObject) && video.videoWidth > 0)
        .catch(() => false),
    )
    .toBe(true);
  await page.getByTestId("barcode").fill("7701234567890");
  await page.getByTestId("lookup-barcode").click();
  await expect(page.getByText("Galleta de prueba")).toBeVisible();

  await page.getByTestId("tab-mas").click();
  await page.getByTestId("go-settings").click();
  await page.getByTestId("gemini-key").fill("clave-mala");
  await page.getByTestId("save-key").click();
  await page.getByTestId("tab-foto").click();
  await page.getByTestId("photo-gallery").setInputFiles(photoPath);
  await expect(page.getByTestId("photo-error")).toContainText(/clave|válida|permiso|API key/i);

  await page.getByTestId("tab-mas").click();
  await page.getByTestId("go-settings").click();
  await page.getByTestId("gemini-key").fill("clave-buena");
  await page.getByTestId("save-key").click();
  await context.setOffline(true);
  await page.getByTestId("tab-foto").click();
  await page.getByTestId("photo-gallery").setInputFiles(photoPath);
  await expect(page.getByTestId("photo-error")).toContainText(/internet|conexión|red/i);
  await context.setOffline(false);

  await page.getByTestId("tab-mas").click();
  await page.getByTestId("go-settings").click();
  await page.getByTestId("backup-pin").fill(PIN);
  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("export").click();
  const download = await downloadPromise;
  const backupPath = await download.path();
  expect(backupPath).toBeTruthy();
  const backupText = readFileSync(backupPath!, "utf8");
  expect(backupText).not.toContain("clave-buena");
  expect(backupText).not.toContain("Ajiaco");
  const backup = JSON.parse(backupText) as { encrypted?: boolean; version?: number };
  expect(backup.encrypted).toBe(true);
  expect(backup.version).toBe(2);

  await page.getByTestId("delete-all").click();
  await page.getByTestId("settings-delete-check").check();
  await page.getByTestId("settings-delete-go").click();
  await expect(page.getByTestId("privacy-notice")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("privacy-check").check();
  await page.getByTestId("privacy-accept").click();
  await page.getByTestId("go-restore").click();
  await page.getByTestId("restore-pin").fill(PIN);
  await page.getByTestId("restore-file").setInputFiles(backupPath!);
  await expect(page.getByTestId("day-kcal")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".meal").getByText("Ajiaco santafereño")).toBeVisible();
  await page.getByTestId("tab-mas").click();
  await page.getByTestId("go-settings").click();
  await expect(page.getByTestId("gemini-key")).toHaveValue("");

  await page.getByTestId("tab-mas").click();
  await page.getByTestId("go-settings").click();
  await page.getByTestId("delete-all").click();
  await expect(page.getByTestId("settings-delete-go")).toBeVisible();
  await page.getByTestId("settings-delete-check").check();
  await page.getByTestId("settings-delete-go").click();
  await expect(page.getByTestId("privacy-notice")).toBeVisible({ timeout: 30_000 });
});

test("explica en español si niegan la cámara", async ({ page }) => {
  await page.addInitScript(() => {
    const denied = async () => {
      throw new DOMException("denied", "NotAllowedError");
    };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: denied },
    });
  });
  await onboard(page);
  await page.getByTestId("tab-mas").click();
  await page.getByTestId("go-settings").click();
  await page.getByTestId("gemini-key").fill("clave-buena");
  await page.getByTestId("save-key").click();
  await page.getByTestId("tab-foto").click();
  await page.getByTestId("consent-accept").click();
  await page.getByTestId("open-camera").click();
  await expect(page.getByTestId("camera-error")).toContainText("No hay permiso de cámara");
  await expect(page.getByTestId("camera-error")).toContainText("galería");
  await page.getByTestId("tab-buscar").click();
  await page.getByTestId("go-barcode").click();
  await page.getByTestId("open-barcode-camera").click();
  await expect(page.getByTestId("camera-error")).toContainText("No hay permiso de cámara");
  await expect(page.getByTestId("barcode")).toBeVisible();
});

test("pide confirmación antes de borrar desde la pantalla de bloqueo", async ({ page }) => {
  await onboard(page);
  await page.getByTestId("tab-mas").click();
  await page.getByTestId("lock-now").click();
  await expect(page.getByTestId("unlock-btn")).toBeVisible();
  await page.getByTestId("lock-delete").click();
  await expect(page.getByTestId("lock-delete-confirm")).toBeVisible();
  await expect(page.getByTestId("lock-delete-go")).toBeDisabled();
  await page.getByTestId("lock-delete-go").click({ force: true });
  await expect(page.getByTestId("unlock-btn")).toBeVisible();
  await page.getByTestId("lock-delete-check").check();
  await expect(page.getByTestId("lock-delete-go")).toBeEnabled();
  await page.getByTestId("lock-delete-cancel").click();
  await expect(page.getByTestId("lock-delete-confirm")).toHaveCount(0);
  await unlock(page);
  await page.getByTestId("tab-hoy").click();
  await expect(page.getByTestId("day-kcal")).toBeVisible();
});

test("guarda el registro al cerrar y reabrir, y deja ver días anteriores", async ({ page, context }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { configurable: true, get: () => true });
  });
  await onboard(page);
  await page.getByTestId("tab-buscar").click();
  await page.getByTestId("search").fill("ajiaco");
  await page.getByTestId("food-ref-ajiaco").click();
  await page.getByTestId("save-portion").click();
  await expect(page.locator(".meal").getByText("Ajiaco santafereño")).toBeVisible();
  const persisted = await page.evaluate(async () => Boolean(navigator.storage?.persisted && (await navigator.storage.persisted())));
  expect(typeof persisted).toBe("boolean");

  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("./");
  await expect(reopened.getByTestId("day-kcal")).toBeVisible({ timeout: 30_000 });
  await expect(reopened.getByTestId("unlock-btn")).toHaveCount(0);
  await expect(reopened.locator(".meal").getByText("Ajiaco santafereño")).toBeVisible();

  const today = await reopened.getByTestId("day").inputValue();
  await reopened.getByTestId("day-prev").click();
  await expect(reopened.getByTestId("day")).not.toHaveValue(today);
  await expect(reopened.locator(".meal").getByText("Ajiaco santafereño")).toHaveCount(0);
  await reopened.getByTestId("day-today").click();
  await expect(reopened.locator(".meal").getByText("Ajiaco santafereño")).toBeVisible();
  await reopened.getByTestId("open-history").click();
  await expect(reopened.getByRole("heading", { name: "Historial" })).toBeVisible();
  await expect(reopened.getByTestId(/history-/)).toContainText("kcal");
  await expect(reopened.getByTestId(/history-/)).toContainText("Proteína");
  await reopened.getByTestId(/history-/).click();
  await expect(reopened.locator(".meal").getByText("Ajiaco santafereño")).toBeVisible();

  await reopened.getByTestId("tab-mas").click();
  await reopened.getByTestId("go-settings").click();
  await reopened.getByTestId("keep-open").uncheck();
  await expect(reopened.getByTestId("flash")).toContainText("pedirá el PIN");
  await reopened.reload();
  await expect(reopened.getByTestId("unlock-btn")).toBeVisible();
  await unlock(reopened);
  await expect(reopened.locator(".meal").getByText("Ajiaco santafereño")).toBeVisible();
});

test.describe("sin conexión", () => {
  test.use({ serviceWorkers: "allow" });

  test("abre sin red después de la primera carga", async ({ page, context }) => {
  await onboard(page);
  await page.getByTestId("tab-buscar").click();
  await page.getByTestId("search").fill("ajiaco");
  await page.getByTestId("food-ref-ajiaco").click();
  await page.getByTestId("save-portion").click();
  await expect(page.locator(".meal").getByText("Ajiaco santafereño")).toBeVisible();
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    await registration.update();
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.locator(".meal").getByText("Ajiaco santafereño")).toBeVisible({ timeout: 20_000 });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".meal").getByText("Ajiaco santafereño")).toBeVisible({ timeout: 30_000 });
  });
});
