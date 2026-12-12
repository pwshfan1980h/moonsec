export async function attachController(page) {
  await page.addInitScript(() => {
    const device = {
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 1, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [device] });
  });
  const setButton = (index, held) =>
    page.evaluate(
      ([index, held]) => {
        const button = navigator.getGamepads()[0].buttons[index];
        button.pressed = held;
        button.value = Number(held);
      },
      [index, held],
    );
  return {
    button: setButton,
    axis: (index, value) =>
      page.evaluate(
        ([index, value]) => {
          navigator.getGamepads()[0].axes[index] = value;
        },
        [index, value],
      ),
    async press(index) {
      await setButton(index, true);
      await page.waitForTimeout(170);
      await setButton(index, false);
      await page.waitForTimeout(130);
    },
  };
}
