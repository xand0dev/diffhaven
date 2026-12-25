import { useState } from 'react';
import type { City } from '../app/state.ts';
import { baseName } from '../domain/paths.ts';
import { githubRepoUrl } from '../domain/links.ts';
import { canTravelFrom } from '../domain/roles.ts';
import { refLabel } from '../domain/repo-ref.ts';
import { useApp, useController } from './context.ts';
import { Atmosphere } from './Atmosphere.tsx';
import { Helm } from './Helm.tsx';
import { Legend } from './Legend.tsx';
import { PartialTree } from './PartialTree.tsx';
import { Search } from './Search.tsx';

export function Hud({ city }: { city: City }) {
  const controller = useController();
  const { file, panel, motion, scene, routeView, voyage, lens } = useApp();
  const [legend, setLegend] = useState(false);
  const { snapshot } = city;
  const link = githubRepoUrl(snapshot);
  const moving = motion !== 'still';
  return (
    <>
      <header className="hud">
        <button type="button" className="wordmark" onClick={() => controller.openLanding()} title="Choose another repository">
          Diffhaven
        </button>
        <div className="hud__place">
          <p className="hud__project">
            {link ? (
              <a href={link} target="_blank" rel="noreferrer">
                {refLabel(snapshot.ref)}
              </a>
            ) : (
              refLabel(snapshot.ref)
            )}
          </p>
          <p className="hud__facts">
            {snapshot.change && `pull request #${snapshot.change.number}, `}
            {snapshot.id.kind === 'github' ? `commit ${snapshot.id.commitSha.slice(0, 7)}, ` : 'bundled sample, '}
            {snapshot.files.length.toLocaleString('en')} {snapshot.files.length === 1 ? 'file' : 'files'}
          </p>
        </div>
        <Search city={city} />
        {scene !== 'absent' && <Atmosphere />}
      </header>

      {voyage && <Helm voyage={voyage} />}
      {!snapshot.complete && !panel && !moving && !voyage && <PartialTree snapshot={snapshot} />}
      {(moving || routeView) && <JourneyBar />}

      {!moving && !(panel && file) && !voyage && (
        <footer className="tools">
          {(file || routeView || lens) && (
            <button type="button" className="button button--quiet" onClick={() => controller.back()}>
              Back
            </button>
          )}
          {scene === 'ready' && (
            <button type="button" className={`tools__boat button ${lens || snapshot.change ? 'button--quiet' : 'button--light'}`} onClick={() => controller.takeBoat()}>
              Take the boat
            </button>
          )}
          {scene !== 'absent' && (
            <button type="button" className="button button--quiet" onClick={() => controller.openOverview()}>
              {snapshot.change ? 'Whole change' : 'Whole city'}
            </button>
          )}
          {!snapshot.change && !lens && !routeView && snapshot.files.some(({ path }) => canTravelFrom(path)) && (
            <button type="button" className="button button--quiet" onClick={() => controller.askStart()}>
              Where to start
            </button>
          )}
          <button type="button" className="button button--quiet" aria-expanded={legend} onClick={() => setLegend(!legend)}>
            Legend
          </button>
          {legend && <Legend city={city} onClose={() => setLegend(false)} />}
        </footer>
      )}
    </>
  );
}

/** Says where the way leads before the first step is taken, and lets the visitor end it at any moment. */
function JourneyBar() {
  const controller = useController();
  const { motion, journey, file, routeView } = useApp();
  if (routeView && journey) {
    return (
      <div className="journey">
        <p className="journey__from">
          {baseName(journey.from)} imports from
        </p>
        <p className="journey__to">{journey.to}</p>
      </div>
    );
  }
  return (
    <div className="journey">
      {journey && motion !== 'approach' && <p className="journey__from">Following the import from {baseName(journey.from)}</p>}
      <p className="journey__to">{file?.path}</p>
      <div className="journey__actions">
        {motion === 'paused' ? (
          <button type="button" className="button button--light" data-focus-next onClick={() => controller.resume()}>
            Continue
          </button>
        ) : (
          <button type="button" className="button button--quiet" data-focus-next onClick={() => controller.skip()}>
            Skip
          </button>
        )}
        <button type="button" className="button button--quiet" onClick={() => controller.back()}>
          Back
        </button>
      </div>
    </div>
  );
}
