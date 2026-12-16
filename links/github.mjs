import { execFileSync } from "node:child_process";
import projects from "../projects.json" with { type: "json" };

// Use the owner from the catalogue. Some projects live in organizations.
function repositoryField(project, i) {
  const match = /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)$/.exec(project.repo);
  if (!match) throw Error("Expected a GitHub repository for " + project.slug);
  return `p${i}: repository(owner:"${match[1]}", name:"${match[2]}") { homepageUrl }`;
}

export function checkLinks(project, homepage, profile, portHomepage) {
  const errors = [];
  const root = project.session ? project.demo : new URL("/", project.demo).href;
  if (homepage !== root && (project.session || homepage !== root.slice(0, -1)))
    errors.push(`${project.repo} Website: expected ${root}, found ${homepage || "(empty)"}`);

  // A featured image or another project's link must not mask a stale row.
  const row = profile.split("\n").find((line) =>
    line.startsWith("|") && line.split("|")[1].includes(`](${project.repo})`),
  );
  if (!row?.includes(`](${project.demo})`))
    errors.push(`${project.slug} profile row: expected ${project.demo}`);
  if (project.port) {
    if (portHomepage !== root && portHomepage !== root.slice(0, -1))
      errors.push(`${project.port.repo} Website: expected ${root}, found ${portHomepage || "(empty)"}`);
    if (!row?.includes(`](${project.port.repo})`))
      errors.push(`${project.slug} profile row: expected ${project.port.repo}`);
  }
  return errors;
}

if (import.meta.main) {
  const entries = projects.flatMap(project => [
    project,
    ...(project.sessions ?? []).map(({ slug, repo }) => ({
      slug, repo, session: true, demo: new URL("#" + slug, project.demo).href,
    })),
  ]);
  const query = `query {
    profile: repository(owner:"niklas-heer", name:"niklas-heer") {
      object(expression:"HEAD:README.md") { ... on Blob { text } }
    }
    ${entries.flatMap((p, i) => [
      repositoryField(p, i),
      ...(p.port ? [repositoryField(p.port, i + "port")] : []),
    ]).join("\n")}
  }`;
  const result = execFileSync("gh", ["api", "graphql", "-f", "query=" + query], {
    encoding: "utf8",
  });
  const { data } = JSON.parse(result);
  const errors = entries.flatMap((project, i) =>
    checkLinks(project, data["p" + i].homepageUrl, data.profile.object.text, data["p" + i + "port"]?.homepageUrl),
  );
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else {
    const websites = entries.length + entries.filter((p) => p.port).length;
    console.log(`Verified ${websites} GitHub websites and ${entries.length} profile demo links.`);
  }
}
