import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.goto('/?app=1');await expect(page.locator('#content h1')).toBeVisible();});
async function rental(page){await page.locator('[data-action="station:2"]').click();await page.locator('[data-action="reserve"]').click();await page.locator('[data-action="unlock"]').click();await page.locator('[data-action="start"]').click();await expect(page.locator('#batteryText')).toBeVisible();}
test('reserve, unlock, low battery swap and return',async({page})=>{
 await rental(page);
 await page.locator('#debug summary').click();
 await page.locator('#testBattery').fill('20');
 await page.locator('[data-action="testBattery"]').click();
 await expect(page.locator('#routeNotice')).toContainText('電量偏低');
 await page.locator('#debug summary').click();
 await page.locator('[data-action="swap:2"]').click();
 await expect(page.locator('#elapsed')).toContainText('換租 1');
 await page.locator('[data-action="return:2"]').click();
 await page.locator('[data-action="finish:2"]').click();
 await expect(page.locator('#content h1')).toContainText('已完成歸還');
 await page.locator('#history').click();
 await expect(page.locator('.receipt')).toHaveCount(1);
});
test('keyboard movement drains battery and release stops',async({page})=>{
 await rental(page);
 await page.keyboard.down('d');await page.waitForTimeout(650);await page.keyboard.up('d');
 await expect.poll(async()=>parseInt(await page.locator('#distanceText').innerText())).toBeGreaterThan(15);
 await page.waitForTimeout(250);const d=await page.locator('#distanceText').innerText();const b=await page.locator('#batteryText').innerText();
 await page.waitForTimeout(400);await expect(page.locator('#distanceText')).toHaveText(d);await expect(page.locator('#batteryText')).toHaveText(b);
 expect(parseInt(b)).toBeLessThan(100);
});
test('mobile layout and pointer joystick',async({page})=>{
 await page.setViewportSize({width:390,height:844});await rental(page);
 await expect(page.locator('#joystick')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const box=await page.locator('#joystick').boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width*.84,box.y+box.height/2);await page.waitForTimeout(650);await page.mouse.up();
 await expect.poll(async()=>parseInt(await page.locator('#distanceText').innerText())).toBeGreaterThan(15);
 await page.waitForTimeout(250);const d=await page.locator('#distanceText').innerText();await page.waitForTimeout(300);await expect(page.locator('#distanceText')).toHaveText(d);
});

test('passing a station never opens a dialog or interrupts movement',async({page})=>{await rental(page);await expect(page.locator('#nearActions [data-action="return:2"]')).toBeVisible();await expect(page.locator('#modal')).not.toBeVisible();await page.keyboard.down('d');await page.waitForTimeout(900);await page.keyboard.up('d');await expect.poll(async()=>parseInt(await page.locator('#distanceText').innerText())).toBeGreaterThan(35);await expect(page.locator('#modal')).not.toBeVisible();await expect(page.locator('#nearActions [data-action="return:2"]')).toHaveCount(0)});

test('station action buttons survive multiple UI ticks during a real pointer press',async({page})=>{await rental(page);const ret=page.locator('#nearActions [data-action="return:2"]');await expect(ret).toBeVisible();const handle=await ret.elementHandle();await page.waitForTimeout(600);expect(await handle.evaluate(el=>el.isConnected)).toBe(true);await ret.click({delay:450});await expect(page.locator('#modal')).toBeVisible();await expect(page.locator('#modal [data-action="finish:2"]')).toBeVisible();await page.locator('#modal [data-action="dismissService"]').click();await page.locator('#nearActions [data-action="swap:2"]').click({delay:450});await expect(page.locator('#elapsed')).toContainText('換租 1')});

for(const choice of ['return','swap'])test('zero battery rescue via real clicks, then '+choice,async({page})=>{
 await rental(page);await page.locator('#debug summary').click();await page.locator('#testBattery').fill('1');await page.locator('[data-action="testBattery"]').click();await page.locator('#debug summary').click();
 await page.keyboard.down('d');await expect.poll(async()=>parseInt(await page.locator('#batteryText').innerText())).toBe(0);await page.keyboard.up('d');
 // At 1% the depleted robot may still be within docking range. Use an off-station route with 4% instead.
 if(await page.locator('#rescueActions [data-action="rescue"]').count()===0){await page.locator('#debug summary').click();await page.locator('#testBattery').fill('5');await page.locator('[data-action="testBattery"]').click();await page.locator('#debug summary').click();await page.keyboard.down('d');await expect.poll(async()=>parseInt(await page.locator('#batteryText').innerText())).toBe(0);await page.keyboard.up('d');}
 const rescue=page.locator('#rescueActions [data-action="rescue"]');await expect(rescue).toBeVisible();const handle=await rescue.elementHandle();await page.waitForTimeout(650);expect(await handle.evaluate(el=>el.isConnected)).toBe(true);await rescue.click({delay:450});await expect(page.locator('#modal')).toBeVisible();await page.locator('#modal [data-action^="rescueGo:"]').click();await expect(page.locator('#modal')).not.toBeVisible();await expect(page.locator('#panelFeedback')).toContainText('救援完成');await page.locator('#nearActions [data-action^="'+choice+':"]').click();if(choice==='return'){await page.locator('#modal [data-action^="finish:"]').click();await expect(page.locator('#content h1')).toContainText('已完成歸還')}else{await expect(page.locator('#elapsed')).toContainText('換租 1');await expect.poll(async()=>parseInt(await page.locator('#batteryText').innerText())).toBeGreaterThanOrEqual(60)}
});
