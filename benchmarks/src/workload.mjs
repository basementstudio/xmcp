export const TOOL_INPUT_FIELDS = ["a", "b"];

export function toolName(index) {
  return `add_${String(index).padStart(4, "0")}`;
}

export function toolDescription(index) {
  return `Add two integers and return the sum as text (benchmark tool ${index})`;
}

export function toolResultText(a, b) {
  return String(a + b);
}

export function callArguments(sequence) {
  return { a: sequence % 1000, b: (sequence * 7) % 1000 };
}
