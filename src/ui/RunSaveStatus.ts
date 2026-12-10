import type { SubmitReport } from '../platform/runSubmitter';

/**
 * The one line on the results screen that says whether the score was saved. It shows the message from
 * the run submitter as it is and does no wording of its own. A late update for an earlier run (the
 * one-minute retry) is ignored once another run has started.
 */
export class RunSaveStatus {
  private current: string | number | null = null;

  constructor(private readonly el: HTMLElement | null = document.getElementById('end-save')) {}

  /** A run has ended and will be submitted: later updates for this run id are shown. */
  begin(runId: string | number): void {
    this.current = runId;
    this.hide();
  }

  /** A new run started: nothing from the last one may appear any more. */
  clear(): void {
    this.current = null;
    this.hide();
  }

  show(report: SubmitReport): void {
    if (!this.el || report.runId !== this.current) return;
    if (report.state === 'skipped' || !report.message) {
      this.hide();
      return;
    }
    this.el.textContent = report.message;
    this.el.hidden = false;
    this.el.classList.toggle('newbest', report.state === 'new-best');
    this.el.classList.toggle('ok', report.state === 'saved');
  }

  private hide(): void {
    if (!this.el) return;
    this.el.hidden = true;
    this.el.textContent = '';
    this.el.classList.remove('newbest', 'ok');
  }
}
