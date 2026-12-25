import { useState, type FormEvent } from 'react';
import { parseRepoAddress, refLabel } from '../domain/repo-ref.ts';
import type { LoadStage } from '../domain/types.ts';
import { Atmosphere } from './Atmosphere.tsx';
import { useApp, useController } from './context.ts';
import { FailureMessage } from './Notices.tsx';

/** First screen, loading and failed loading: one place, so that the harbour stays the same behind all three. */
export function Landing() {
  const { phase, target, scene } = useApp();
  return (
    <main className="landing">
      <header className="landing__head">
        <p className="wordmark">Diffhaven</p>
        {scene !== 'absent' && <Atmosphere />}
      </header>
      {phase === 'landing' && (
        <>
          <h1>Walk through your code.</h1>
          <p className="landing__what">Open any public GitHub repository as a 3D city, or see which files a pull request may have forgotten.</p>
          <AddressForm />
        </>
      )}
      {phase === 'loading' && target && (
        <>
          <h1 className="landing__target">
            {refLabel(target.ref)}
            {target.pull !== null && ` #${target.pull}`}
          </h1>
          <Stages />
        </>
      )}
      {phase === 'failed' && (
        <>
          <h1 className="landing__target">{target ? refLabel(target.ref) : 'This link leads nowhere'}</h1>
          <FailureMessage />
        </>
      )}
    </main>
  );
}

const PROBLEMS = {
  blank: 'Type the address of a public repository, for example vitejs/vite.',
  'not-github': 'Only repositories on github.com can be opened.',
  'not-a-root': 'Use the address of a repository, owner/repo, or of a pull request.',
  'invalid-name': 'GitHub does not allow such a name. Check the spelling.',
} as const;

function AddressForm() {
  const controller = useController();
  const [address, setAddress] = useState('');
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseRepoAddress(address);
    if (parsed.ok) controller.openRepository(parsed.ref, parsed.pull ?? null);
    else setProblem(parsed.reason);
  };

  return (
    <form className="address" onSubmit={submit} noValidate>
      <div className="address__row">
        <input
          aria-label="Address of a public GitHub repository or pull request"
          aria-describedby={problem ? 'address-problem' : undefined}
          aria-invalid={problem !== null}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          inputMode="url"
          enterKeyHint="go"
          placeholder="owner/repo or a pull request link"
          value={address}
          onChange={(event) => {
            setAddress(event.target.value);
            setProblem(null);
          }}
        />
        <button type="submit" className="button button--light">
          Explore
        </button>
      </div>
      {problem && (
        <p id="address-problem" className="address__problem" role="alert">
          {PROBLEMS[problem]}
        </p>
      )}
      <div className="address__demo">
        <button type="button" className="button button--text" onClick={() => controller.openDemo()}>
          Try the demo
        </button>
        <button type="button" className="button button--text" onClick={() => controller.openDemoChange()}>
          Try a pull request
        </button>
        <a className="button button--text" href="guide/">
          Guide
        </a>
        <a className="button button--text address__source" href="https://github.com/xand0dev/diffhaven" target="_blank" rel="noreferrer">
          Source code
        </a>
      </div>
    </form>
  );
}

const STAGES: readonly (readonly [LoadStage, string])[] = [
  ['repository', 'Finding the repository'],
  ['commit', 'Reading its latest commit'],
  ['pull', 'Finding the pull request'],
  ['changes', 'Reading its changes'],
  ['tree', 'Reading the list of files'],
  ['plan', 'Laying out the streets'],
];

function Stages() {
  const { stage, target } = useApp();
  const controller = useController();
  const github = target?.ref.kind === 'github';
  const skipped: readonly LoadStage[] = !github ? ['repository', 'commit', 'pull', 'changes'] : target?.pull ? ['repository', 'commit'] : ['pull', 'changes', ...(target?.pinned ? (['repository'] as const) : [])];
  const steps = STAGES.filter(([key]) => !skipped.includes(key));
  const at = steps.findIndex(([key]) => key === stage);
  return (
    <div className="stages">
      <ol>
        {steps.map(([key, name], index) => (
          <li key={key} data-state={index < at ? 'done' : index === at ? 'now' : 'later'} aria-current={index === at ? 'step' : undefined}>
            {key === 'commit' && target?.pinned ? 'Reading the linked commit' : name}
          </li>
        ))}
      </ol>
      <button type="button" className="button button--text" onClick={() => controller.back()}>
        Cancel
      </button>
    </div>
  );
}
