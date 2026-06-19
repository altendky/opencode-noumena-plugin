# Configuration

The plugin should require only a plugin entry for the common case.

## Plugin Entry

Expected opencode config after publish:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["opencode-noumena-plugin"]
}
```

During local development, the plugin can be loaded from a local file or package
directory:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["/home/altendky/repos/opencode-noumena-plugin"]
}
```

opencode loads plugin config at startup.
After changing plugin files or opencode config, restart opencode.

## Model Selection

The default model should be selected as:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["opencode-noumena-plugin"],
  "model": "noumena/kimi-2.7-coder"
}
```

The plugin should register the user-facing model ID `kimi-2.7-coder` and map it
to Noumena's API model ID.

## API-Key Environment Auth

Users should be able to authenticate with:

```sh
NOUMENA_API_KEY=... opencode
```

This path needs explicit test coverage because opencode's `auth.loader` hook is
not called for env-only credentials.

## Stored Auth

Expected login command after the plugin is installed:

```sh
opencode auth login --provider noumena
```

Some opencode versions may also support:

```sh
opencode auth login noumena
```

The plugin docs should prefer `--provider noumena` because older opencode builds
treated positional input as a possible metadata URL.

## User Overrides

User config should be able to override the injected provider.

Example override shape:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["opencode-noumena-plugin"],
  "provider": {
    "noumena": {
      "options": {
        "baseURL": "https://api.noumena.test/v1"
      },
      "models": {
        "kimi-2.7-coder": {
          "limit": {
            "context": 200000,
            "output": 256000
          }
        }
      }
    }
  }
}
```

The implementation should merge defaults under user-provided values, not erase
overrides.
