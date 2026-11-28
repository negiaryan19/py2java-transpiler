import test from 'node:test';
import assert from 'node:assert/strict';
import { GET as getOpenApi } from '../app/api/v1/openapi.json/route.js';
import { POST as migratePost } from '../app/api/v1/projects/migrate/route.js';

test('V2.2 OpenAPI 3.1 spec documents V2.1/V2.2 contracts and 429 Retry-After headers', async () => {
  const res = await getOpenApi();
  assert.equal(res.status, 200);
  const spec = await res.json();

  assert.equal(spec.openapi, '3.1.0');
  assert.equal(spec.info.version, '2.2.0');
  assert.ok(spec.components?.schemas?.ValidationStatus);
  assert.ok(spec.components?.schemas?.DependencyReport);
  assert.ok(spec.components?.schemas?.SelectionContext);

  for (const pathKey of [
    '/api/v1/convert',
    '/api/v1/analyze',
    '/api/v1/verify',
    '/api/v1/repair',
    '/api/v1/intelligence',
    '/api/v1/projects/migrate',
  ]) {
    const resp429 = spec.paths[pathKey]?.post?.responses?.['429'];
    assert.ok(resp429?.headers?.['Retry-After'], `${pathKey} must document Retry-After on 429`);
  }

  assert.ok(spec.paths['/api/v1/analyze'].post.requestBody.content['application/json'].schema.properties.skip_registry);
  assert.ok(spec.paths['/api/v1/projects/migrate'].post.requestBody.content['application/json'].schema.properties.skip_registry);
  assert.ok(
    spec.paths['/api/v1/intelligence'].post.requestBody.content['application/json'].schema.properties.action.enum.includes(
      'convert-selection'
    )
  );
});

test('V2.2 Maven Migration bundles .github/workflows/ci.yml matching target Java version', async () => {
  const req = new Request('http://localhost/api/v1/projects/migrate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      java_version: '21',
      skip_registry: true,
      files: [{ path: 'main.py', content: 'print("hello ci")' }],
    }),
  });

  const res = await migratePost(req);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);

  const ciFile = body.generatedFiles.find((f) => f.name === '.github/workflows/ci.yml');
  assert.ok(ciFile, 'Expected .github/workflows/ci.yml in generatedFiles');
  assert.ok(ciFile.content.includes("java-version: '21'"));
  assert.ok(ciFile.content.includes('mvn -B clean test'));
});

test('V2.2 Gradle Migration bundles build.gradle, settings.gradle, and Gradle CI workflow', async () => {
  const req = new Request('http://localhost/api/v1/projects/migrate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      java_version: '21',
      build_tool: 'gradle',
      skip_registry: true,
      files: [{ path: 'app.py', content: 'print("hello gradle")' }],
    }),
  });

  const res = await migratePost(req);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.buildTool, 'gradle');

  const buildGradle = body.generatedFiles.find((f) => f.name === 'build.gradle');
  const settingsGradle = body.generatedFiles.find((f) => f.name === 'settings.gradle');
  const ciFile = body.generatedFiles.find((f) => f.name === '.github/workflows/ci.yml');
  assert.ok(buildGradle && buildGradle.content.includes('JavaLanguageVersion.of(21)'));
  assert.ok(settingsGradle && settingsGradle.content.includes("rootProject.name = 'migrated-project'"));
  assert.ok(ciFile && ciFile.content.includes('gradle clean test'));
});
