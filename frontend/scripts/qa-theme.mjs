// Theme choices live in the header utility menu (#350). Open it when the option is not visible, pick, then close.
export async function chooseTheme(page, theme) {
  const option = page.getByRole('button', { name: theme === 'light' ? '라이트 테마' : '다크 테마', exact: true })
  if (!(await option.isVisible())) await page.getByRole('button', { name: '설정 및 계정 메뉴' }).click()
  await option.click()
  await page.keyboard.press('Escape')
}
