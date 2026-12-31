/**
 * GO TIME STUDIO - VOICE ACTION BRIDGE
 * Go Time Software
 *
 * Connects matched JSON voice commands
 * to the registered Studio action dispatcher.
 *
 * No hardcoded spoken phrases.
 */

export function createVoiceActionBridge({
  dispatcher,
  registry = null,
  onStatus = null,
  onError = console.error
} = {}) {
  if (
    !dispatcher ||
    typeof dispatcher.dispatch !== "function"
  ) {
    throw new Error(
      "Studio action dispatcher required."
    );
  }

  function status(text) {
    onStatus?.(text);
  }

  function resolveAction(command) {
    if (
      !command ||
      typeof command.action !== "string"
    ) {
      throw new Error(
        "Voice command has no action."
      );
    }

    const actionId = command.action;

    if (registry) {
      const definition = registry.getAction(actionId);

      if (!definition) {
        throw new Error(
          `Action missing from JSON registry: ${actionId}`
        );
      }

      return definition.handler;
    }

    return actionId;
  }

  async function execute(command) {
    try {
      const handler = resolveAction(command);

      if (!dispatcher.hasAction(handler)) {
        throw new Error(
          `Action handler unavailable: ${handler}`
        );
      }

      status(`Running: ${handler}`);

      const result = await dispatcher.dispatch(command);
      status(`Completed: ${command.transcript || handler}`);
      return result;
    } catch (error) {
      onError?.(error);
      throw error;
    }
  }

  return { execute };
}
