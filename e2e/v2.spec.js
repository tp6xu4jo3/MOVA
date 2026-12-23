import {test,expect} from '@playwright/test';
const dogAt=page=>page.locator('#dog').evaluate(el=>el.getAttribute('transform').match(/-?[\d.]+/g).slice(0,2).map(Number));
test('dark by default, light choice survives reload and entering the app',async({page})=>{
 await page.goto('/');const html=page.locator('html');await expect(html).toHaveAttribute('data-theme','dark');
 await page.locator('.theme-toggle').click();await expect(html).toHaveAttribute('data-theme','light');
 await page.reload();await expect(html).toHaveAttribute('data-theme','light');
 await page.goto('/?app=1');await expect(html).toHaveAttribute('data-theme','light');
 await page.locator('.theme-toggle').click();await expect(html).toHaveAttribute('data-theme','dark');
});
test('hero opens stations and pricing has no button',async({page})=>{
 await page.goto('/');await expect(page.locator('.hero-copy .home-button')).toContainText('探索站點');await expect(page.locator('#pricing .home-button')).toHaveCount(0);
});
test('called robot visibly runs to the default off-station location, then unlocks',async({page})=>{
 await page.goto('/?app=1');await expect(page.locator('#location')).toHaveValue('-1');await expect(page.locator('#dog')).toBeHidden();
 await page.locator('[data-action="call"]').click();await expect(page.locator('#dog')).toBeVisible();await expect(page.locator('#dog')).toHaveClass('running');
 const a=await dogAt(page);await page.waitForTimeout(1500);const b=await dogAt(page);expect(Math.hypot(a[0]-b[0],a[1]-b[1])).toBeGreaterThan(20);
 await expect(page.locator('[data-action="unlock"]')).toBeEnabled({timeout:8000});await expect(page.locator('#dog')).not.toHaveClass('running');
 await page.locator('[data-action="unlock"]').click();await page.locator('[data-action="start"]').click();await expect(page.locator('#batteryText')).toBeVisible();
});
test('mobile headers fit with the theme button',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 for(const url of ['/','/?app=1']){await page.goto(url);await expect(page.locator('.theme-toggle')).toBeInViewport({ratio:1});await expect(page.locator('.account-toggle')).toBeInViewport({ratio:1});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)}
});
