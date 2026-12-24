/** A sentence they got wrong, said from memory, becomes a poster. After peeking it doesn't. */
import { type Page, expect, test } from "@playwright/test";

test.skip(Boolean(process.env.E2E_URL), "Uses the scripted review.");

/** Somebody who hums for a second whenever the microphone opens. What was understood is up to the test. */
async function speaker(page: Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const voice = new OscillatorNode(context, { type: "sawtooth", frequency: 140 });
      const out = new MediaStreamAudioDestinationNode(context);
      voice.connect(new GainNode(context, { gain: 0.4 })).connect(out);
      voice.start(context.currentTime + 0.5);
      voice.stop(context.currentTime + 1.7);
      return out.stream;
    };
  });
  await page.route("**/api/speech/check", (route) =>
    route.fulfill({ json: { heard: "…", words: [], correct: true } }),
  );
}

test("say a corrected sentence from memory", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  await speaker(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Heizung ist kalt/ }).click();
  await expect(page).toHaveURL(/\/talk\//);
  const id = new URL(page.url()).pathname.split("/").at(-1)!;
  const headers = { origin: baseURL! };
  for (const text of [
    "Guten Tag, ich rufe an, weil meine Heizung ist kaputt seit drei Tage.",
    "Vielen Dank und auf Wiederhören.",
  ]) {
    const said = await page.request.post(`/api/talks/${id}/turn`, { headers, data: { text } });
    expect(said.ok()).toBe(true);
  }
  expect((await page.request.post(`/api/talks/${id}/finish`, { headers })).ok()).toBe(true);

  // Whoever doesn't know what they meant to say can ask, without turning the card
  await page.goto("/cards");
  await page.getByRole("button", { name: "What does this mean?" }).click();
  await expect(page.getByText(/Since when has the heating been cold/)).toBeVisible();
  await expect(page.getByText("You said this. How is it right?")).toBeVisible();
  await page.screenshot({
    path: `test-results/e2e/screens/${test.info().project.name}/card-meaning.png`,
  });

  const sayIt = page.getByRole("button", { name: "Say it", exact: true });
  const again = async () => {
    await page.goto(`/app/talk/${id}`);
    await page.getByRole("button", { name: "Say it right" }).first().click();
    await expect(page.getByText("Now without looking. How does it go?")).toBeVisible();
  };
  await again();
  await page.getByRole("button", { name: "Show me" }).click();
  await sayIt.click();
  await expect(page.getByText("That's it. It comes back on your cards.")).toBeVisible();

  await again();
  await sayIt.click();
  await expect(page.getByText("From memory. That one is yours.")).toBeVisible();
  await page.waitForTimeout(700);
  await page.screenshot({
    path: `test-results/e2e/screens/${test.info().project.name}/by-heart.png`,
  });
});
