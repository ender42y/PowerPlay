import { TestBed } from '@angular/core/testing';
import {
  createPhase0State,
  forecastCommission,
  HOME,
  PHASE_0_RULESET,
  systemById,
  type Forecast,
} from '@powerplay/engine';
import { ForecastView } from './forecast-view';

function forecastFor(typeId: string, horizonTicks = 4_320): Forecast {
  const state = createPhase0State();
  // As if Home had already completed a Foundry, which the Yard requires — the
  // same setup the engine's own cascade scenario uses.
  systemById(state, HOME).production['commonAlloys'] = 3;

  return forecastCommission(state, PHASE_0_RULESET, { systemId: HOME, typeId }, { horizonTicks });
}

function render(forecast: Forecast | null) {
  const fixture = TestBed.createComponent(ForecastView);
  fixture.componentRef.setInput('forecast', forecast);
  fixture.detectChanges();
  return fixture;
}

describe('ForecastView', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('says there is nothing to read when given no Forecast', () => {
    const text = (render(null).nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('No Forecast');
  });

  it('names Commodities and tiers from the vocabulary, never their keys', () => {
    const text = (render(forecastFor('relay-post')).nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Metals');
    expect(text).not.toContain('metals');
    // The Relay Post draws entirely on Kestrel's own Metals.
    expect(text).toContain('Local Stock');
  });

  it('draws one bar segment per tier that actually supplied something', () => {
    const fixture = render(forecastFor('relay-post'));
    const segments = (fixture.nativeElement as HTMLElement).querySelectorAll('.seg');

    expect(segments.length).toBe(1);
    expect((segments[0] as HTMLElement).classList).toContain('tier-local');
  });

  it('shows the Open Market where the Network cannot cover a Manifest', () => {
    // The Orbital Yard needs Construction Goods, which Kestrel does not make.
    const fixture = render(forecastFor('orbital-yard'));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Open Market');
    expect((fixture.nativeElement as HTMLElement).querySelector('.seg.tier-market')).toBeTruthy();
  });

  it('warns when a Manifest does not fill inside the horizon', () => {
    // One hour is nowhere near enough for the Orbital Yard.
    const fixture = render(forecastFor('orbital-yard', 60));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('.warning')).toBeTruthy();
    expect(host.textContent).toContain('outrunning its supply');
  });

  it('reports a completion time when the Manifest does fill', () => {
    const host = render(forecastFor('relay-post')).nativeElement as HTMLElement;
    expect(host.querySelector('.warning')).toBeNull();
    expect(host.textContent).toContain('Completes in');
  });
});
