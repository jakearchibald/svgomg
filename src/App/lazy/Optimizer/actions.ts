import { output } from '../../../state/app';
import { showToast } from '../../../state/toasts';

export async function copyOutput() {
  if (!output.value) return;
  try {
    await navigator.clipboard.writeText(output.value.text);
    showToast('Copied');
  } catch {
    showToast("Couldn't copy");
  }
}
