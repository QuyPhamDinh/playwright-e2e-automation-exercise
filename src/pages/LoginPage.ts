import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export class LoginPage extends BasePage {
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly loginButton: Locator;
  readonly formRegion: Locator;
  readonly loginHeading: Locator;
  readonly signupHeading: Locator;
  readonly loggedInAs: Locator;
  readonly logoutLink: Locator;

  constructor(page: Page) {
    super(page);
    this.emailInput = page.getByTestId('login-email');
    this.passwordInput = page.getByTestId('login-password');
    this.loginButton = page.getByTestId('login-button');
    this.formRegion = page.locator('#form .container');
    this.loginHeading = page.getByRole('heading', { name: 'Login to your account' });
    this.signupHeading = page.getByRole('heading', { name: 'New User Signup!' });
    this.loggedInAs = page.locator('a').filter({ hasText: 'Logged in as' });
    this.logoutLink = page.getByText('Logout', { exact: true });
  }

  async goto(): Promise<void> {
    await super.goto('/login');
  }

  async login(email: string, password: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    const [loginResponse] = await Promise.all([
      this.page.waitForResponse(
        (response) => response.url().includes('/login') && response.request().method() === 'POST',
      ),
      this.loginButton.click(),
    ]);
    if (loginResponse.status() >= 500) {
      throw new Error(`UI login failed with HTTP ${loginResponse.status()}`);
    }
  }

  async expectLoggedInAs(name: string): Promise<void> {
    await expect(this.loggedInAs).toContainText(`Logged in as ${name}`);
  }

  async expectLogoutVisible(): Promise<void> {
    await expect(this.logoutLink).toBeVisible();
  }
}
