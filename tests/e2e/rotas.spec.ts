import { test, expect } from "@playwright/test";

test.describe("Rotas principais do CVCerto", () => {
  test("deve renderizar a tela de login em /login sem erros", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("#root")).toBeVisible();
    await expect(page.locator("form")).toBeVisible();
  });

  test("deve redirecionar rota privada / para /login quando não autenticado", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator("form")).toBeVisible();
  });

  test("mantém login e cadastro operáveis a 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/login");
    const email = page.getByLabel("E-mail");
    const password = page.getByLabel("Senha");
    await expect(email).toHaveAttribute("autocomplete", "username");
    await expect(password).toHaveAttribute("autocomplete", "current-password");
    expect(await email.evaluate(field => getComputedStyle(field).fontSize)).toBe("16px");
    await page.getByRole("button", { name: /crie sua conta/i }).click();
    await expect(password).toHaveAttribute("autocomplete", "new-password");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});
