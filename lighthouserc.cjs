const { devices, profiles } = require("./scripts/lighthouse/profiles.cjs");
const device = process.env.LHCI_DEVICE || "mobile";
if (!devices.includes(device)) throw new Error("Unknown LHCI_DEVICE");
const baseUrl = new URL(process.env.LIGHTHOUSE_BASE_URL || "https://aura-academy.uk");
const profile = process.env.LHCI_PROFILE || "public";
if (!Object.hasOwn(profiles, profile)) {
  throw new Error("Unknown LHCI_PROFILE");
}
const authenticated = profile !== "public";
const paths = profiles[profile];
const numberOfRuns = Number(process.env.LHCI_RUNS || 3);
if (!Number.isInteger(numberOfRuns) || numberOfRuns < 1 || numberOfRuns > 5) {
  throw new Error("LHCI_RUNS must be an integer between 1 and 5");
}

module.exports = {
  ci: {
    collect: {
      url: paths.map((path) => new URL(path, baseUrl).href),
      numberOfRuns,
      ...(authenticated
        ? {
            puppeteerScript: "./scripts/lighthouse/auth.cjs",
            chromePath: process.env.CHROME_PATH,
            puppeteerLaunchOptions: {
              args: ["--no-sandbox", "--disable-dev-shm-usage"],
            },
          }
        : {}),
      settings: {
        ...(device === "desktop" ? { preset: "desktop" } : {}),
        onlyCategories: [
          "performance",
          "accessibility",
          "best-practices",
          ...(!authenticated ? ["seo"] : []),
        ],
        ...(authenticated
          ? { disableStorageReset: true }
          : { chromeFlags: "--headless --no-sandbox --disable-dev-shm-usage" }),
      },
    },
    assert: {
      assertions: {
        "categories:performance": ["warn", { minScore: 0.9, aggregationMethod: "median" }],
        "categories:accessibility": ["warn", { minScore: 0.95, aggregationMethod: "median" }],
        "categories:best-practices": ["warn", { minScore: 0.95, aggregationMethod: "median" }],
        ...(!authenticated
          ? { "categories:seo": ["warn", { minScore: 0.9, aggregationMethod: "median" }] }
          : {}),
      },
    },
    upload: {
      target: "filesystem",
      outputDir: `lighthouse-reports/${profile}/${device}`,
      reportFilenamePattern: "%%PATHNAME%%-%%DATETIME%%.report.%%EXTENSION%%",
    },
  },
};
