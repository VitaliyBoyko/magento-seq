#!/usr/bin/env bash
# SPDX-FileCopyrightText: Private Entrepreneur Vitalii Boiko
# SPDX-License-Identifier: MIT

set -euo pipefail

if [[ ${1:-} != --coverage || $# -gt 2 || (${2:-} != '' && ${2:-} != --update-readme) ]]; then
    echo 'Usage: bash Test/MageLens/run.sh --coverage [--update-readme]' >&2
    exit 2
fi

repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
platform=${SEQ_TEST_PLATFORM:-mageos}
version=${SEQ_TEST_VERSION:-4.2.0}
php_image=${SEQ_TEST_PHP_IMAGE:-}
db_image=${SEQ_TEST_DB_IMAGE:-}
magelens=v1.10.0
install_options=(--container-only)
case "$platform" in
    mageos) install_options+=(--mageos) ;;
    magento) ;;
    *) echo "Unsupported platform: $platform" >&2; exit 2 ;;
esac
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-p[0-9]+)?$ ]] || exit 2
if [[ "$platform-$version" == magento-2.4.7-p10 ]]; then
    magelens=v1.9.4
fi

mkdir -p "$repo/.magelens"
cd "$(mktemp -d "$repo/.magelens/$platform-$version.XXXXXX")"
echo "MageLens work directory: $PWD"
project=$(basename "$PWD" | tr '[:upper:].' '[:lower:]-')
cleanup() {
    if [[ -f .runtime/compose-project-name ]]; then
        ./bin/application-compose down --volumes || return
    fi
}

curl -fsSL --retry 3 "https://codeload.github.com/MageLens/MageLens/tar.gz/refs/tags/$magelens" \
    | tar -xz --strip-components=1

python3 - "$platform" "$version" "$php_image" "$db_image" <<'PY'
import json
import re
import sys
from pathlib import Path

platform, version, php_image, db_image = sys.argv[1:]
dependencies = Path('dependencies.yaml')
config = dependencies.read_text()
key = 'MAGEOS_VERSION' if platform == 'mageos' else 'MAGENTO_VERSION'
config = re.sub(rf'^{key}: .*$', f'{key}: "{version}"', config, flags=re.MULTILINE)
if php_image:
    config = re.sub(r'^PHP_IMAGE: .*$', f'PHP_IMAGE: "{php_image}"', config, flags=re.MULTILINE)
dependencies.write_text(config)

if db_image:
    compose = Path('compose.yaml')
    compose.write_text(compose.read_text().replace('  db:\n', f'  db:\n    image: {db_image}\n', 1))

# Install Magento first, as in the module's documented installation sequence.
# Magento 2.4.8 can log while its store configuration is still being created.
setup = Path('docker/php/install-magento.sh')
setup_finish = '--cache-backend-redis-db=0 --no-interaction\nfi'
assert setup_finish in setup.read_text()
setup.write_text(setup.read_text().replace(setup_finish, '''--cache-backend-redis-db=0 \\
        --disable-modules=VitaliiBoiko_Seq,Test_SeqFixture --no-interaction
    as_app php bin/magento module:enable VitaliiBoiko_Seq Test_SeqFixture
fi'''))

if platform == 'magento':
    # Use Mage-OS's public mirror of the unchanged Magento Open Source packages.
    # The pinned installer normally prompts for Adobe Marketplace credentials.
    install = Path('bin/install')
    auth = '    "$ROOT/bin/setup-composer-auth"'
    assert auth in install.read_text()
    install.write_text(install.read_text().replace(auth, '    : # Public Composer mirror'))
    download = Path('docker/php/download-magento.sh')
    source = download.read_text()
    assert 'https://repo.magento.com/' in source
    source = source.replace('https://repo.magento.com/', 'https://mirror.mage-os.org/')
    if version in ('2.4.7-p10', '2.4.8-p5'):
        # Allow the dependencies required by these exact releases in the
        # disposable test project and retain advisory reporting.
        rules = {'web-token/jwt-framework': {'constraint': '^3.1', 'on-audit': False}}
        if version == '2.4.7-p10':
            rules['league/flysystem'] = {'constraint': '^2.4', 'on-audit': False}
        policy = json.dumps(rules, separators=(',', ':'))
        stage = 'cd "$stage"'
        assert stage in source
        source = source.replace(stage, stage + f"\ncomposer config --no-plugins --json policy.advisories.ignore '{policy}'")
    download.write_text(source)

if (platform, version) == ('magento', '2.4.7-p10'):
    # MageLens 1.9.4 runs the PHP/JS/template collectors on PHP 8.3 with a
    # PHP 8.3-compatible report library. Its default report library needs 8.4.
    manifest = Path('docker/php/composer.json')
    manifest.write_text(manifest.read_text().replace('"14.5.2"', '"12.5.8"'))
    dockerfile = Path('docker/php/Dockerfile')
    install = 'RUN composer install --no-dev'
    assert install in dockerfile.read_text()
    dockerfile.write_text(dockerfile.read_text().replace(install, 'RUN composer update --no-dev'))
    report_data = Path('docker/php/report-data.php')
    report_data.write_text(report_data.read_text().replace('::fromLineCoverage(', '::fromXdebugWithoutPathCoverage('))
    report = Path('docker/php/report.php')
    report.write_text(report.read_text().replace('->process($report,', '->process($coverage,'))
else:
    # MageLens 1.10 validates the exact interceptor source before trusting
    # plugin evidence. These releases retain the verified hook call sites.
    fingerprints = {
        ('magento', '2.4.8-p5'): '4ef4cc151be5ac92f9f339f6150169fbd90a6387ba30839987828c8cf4e62d15',
        ('mageos', '4.1.0'): 'dc0b03aa6269852a837aa3b1ad73db34fd5b190984a836bdb80ef6a1d1b212af',
        ('mageos', '4.2.0'): 'dc0b03aa6269852a837aa3b1ad73db34fd5b190984a836bdb80ef6a1d1b212af',
    }
    fingerprint = fingerprints.get((platform, version))
    if fingerprint:
        collector = Path('docker/php/xml-plugins.php')
        original = '2139b5d396906f0eebba878c428afd74777235c835fb3680cfd608a5f610f1a4'
        assert original in collector.read_text()
        collector.write_text(collector.read_text().replace(original, fingerprint))
    if (platform, version) == ('magento', '2.4.8-p5'):
        # Magento 2.4.8 evaluates layout cacheability on every call.
        layout = Path('docker/php/xml-layout-structure.php')
        source = layout.read_text()
        cached = "$cached ??= new \\ReflectionProperty(Layout::class, 'isCacheableCache');"
        assert cached in source
        layout.write_text(source.replace(cached, "if (property_exists(Layout::class, 'isCacheableCache')) { " + cached + " }")
            .replace("$cached->getValue($layout) === null", "($cached === null || $cached->getValue($layout) === null)"))
PY

# Exclude MageLens's example application from this module's coverage totals.
rm -rf src/app/code/Application src/app/design/frontend/Application
module=src/app/code/VitaliiBoiko/Seq
fixture=src/app/code/Test/SeqFixture
mkdir -p "$module" "$(dirname "$fixture")"
for entry in Api Block Model Plugin Test etc view composer.json registration.php; do
    cp -R "$repo/$entry" "$module/"
done
cp -R "$repo/Test/MageLens/Fixture" "$fixture"

cat > .env <<EOF
APPLICATION_PORT=${SEQ_TEST_HTTP_PORT:-18080}
APPLICATION_HTTPS_PORT=${SEQ_TEST_HTTPS_PORT:-18443}
RUNNER_VIEW_PORT=${SEQ_TEST_VIEW_PORT:-16080}
EOF

trap 'status=$?; cleanup || status=1; exit "$status"' EXIT
./install.sh "${install_options[@]}" --project-name "$project" seq-coverage.test
./bin/application-compose exec -T phpfpm php bin/magento setup:static-content:deploy \
    -f --area frontend --theme Magento/luma -j 1 en_US
./bin/application-compose exec -d -T runner node "$module/Test/MageLens/seq-server.cjs"
./bin/runner node -e '
    (async () => {
        for (let attempt = 0; attempt < 20; attempt++) {
            const response = await fetch("http://localhost:5341/api").catch(() => null);
            if (response?.ok) return;
            await new Promise(resolve => setTimeout(resolve, 250));
        }
        throw new Error("Seq capture server did not start");
    })().catch(error => { console.error(error); process.exitCode = 1; });
'
./bin/application-compose exec -T phpfpm php "${module#src/}/Test/MageLens/configure.php"
./bin/run-coverage
if [[ -x ./bin/export-coverage ]]; then
    ./bin/export-coverage
fi

if [[ ${2:-} == --update-readme ]]; then
    mkdir -p "$repo/.github/badges"
    cp coverage/badges/{cypress,php,js,templates}.svg "$repo/.github/badges/"
fi
