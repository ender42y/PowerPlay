import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PHASE_0_RULESET } from '@powerplay/engine';
import { GameStore } from '../state/game-store';
import { Bench } from './bench';

describe('Bench', () => {
  let fixture: ComponentFixture<Bench>;
  let store: GameStore;

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function clickButtonLabelled(text: string): void {
    const button = [...host().querySelectorAll('button')].find((candidate) =>
      candidate.textContent?.trim().startsWith(text),
    );
    if (!button) throw new Error(`No button labelled "${text}"`);
    button.click();
    fixture.detectChanges();
  }

  function commissionButton(): HTMLButtonElement {
    const button = [...host().querySelectorAll('button')].find(
      (candidate) => candidate.textContent?.trim() === 'Commission',
    );
    if (!button) throw new Error('No Commission button');
    return button;
  }

  /** Pick an option in the nth <select> of the commission controls. */
  function choose(index: number, value: string): void {
    const select = host().querySelectorAll('select')[index];
    if (!select) throw new Error(`No select at index ${index}`);
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({});
    store = TestBed.inject(GameStore);
    store.loadFixture();
    fixture = TestBed.createComponent(Bench);
    fixture.detectChanges();
  });

  it('opens on the fixture at tick zero', () => {
    expect(host().textContent).toContain('Bench');
    // Which ruleset is in force has to be on screen — it is the boundary a save
    // cannot cross (ADR-0003) — but pinning the literal here only breaks the
    // Bench every time the balance moves.
    expect(host().textContent).toContain(PHASE_0_RULESET.version);
    expect(store.tick()).toBe(0);
  });

  it('warps time forward by the chosen step', () => {
    clickButtonLabelled('+1h');
    expect(store.tick()).toBe(60);
  });

  it('shows a Forecast before anything is committed', () => {
    expect(host().querySelector('app-forecast-view')).toBeTruthy();
    expect(host().textContent).toContain('before committing');
    // Reading a Forecast must not commit one.
    expect(store.builds().length).toBe(0);
  });

  it('commissions the selected Build and lists it under construction', () => {
    clickButtonLabelled('Commission');

    expect(store.builds().length).toBe(1);
    expect(host().textContent).toContain('Under construction (1)');
  });

  it('moves a Build to completed once it is supplied', () => {
    clickButtonLabelled('Commission');
    // The Relay Post is 50 Metals at 10/tick against Kestrel's own Stock.
    store.advanceTicks(60);
    fixture.detectChanges();

    expect(store.completedBuilds().length).toBe(1);
    expect(host().textContent).toContain('Completed (1)');
  });

  it('explains a Build the rules refuse, and will not let it be committed', () => {
    // Vela Minor makes no Metals, which the Alloy Foundry requires.
    choose(0, 'vela-minor');
    choose(1, 'alloy-foundry');

    expect(host().querySelector('.refused')?.textContent).toContain('does not produce');
    expect(commissionButton().disabled).toBe(true);

    clickButtonLabelled('Commission');
    expect(store.builds().length).toBe(0);
  });

  it('re-enables commissioning once a workable pairing is chosen', () => {
    choose(0, 'vela-minor');
    choose(1, 'alloy-foundry');
    expect(commissionButton().disabled).toBe(true);

    choose(1, 'relay-post');

    expect(host().querySelector('.refused')).toBeNull();
    expect(commissionButton().disabled).toBe(false);
  });

  it('shows Stock against its cap for every System', () => {
    expect(host().textContent).toContain('Kestrel');
    expect(host().textContent).toContain('Vela Minor');
    expect(host().textContent).toContain('Tamber');
    expect(host().textContent).toContain('Toward cap');
  });

  it('flags a System producing Overflow once its Stock is at cap', () => {
    store.advanceTicks(2_000);
    fixture.detectChanges();
    expect(host().textContent).toContain('at cap — producing Overflow');
  });

  it('keeps the raw state dump collapsed until asked for', () => {
    expect(host().querySelector('.raw')).toBeNull();
    clickButtonLabelled('Show');
    expect(host().querySelector('.raw')?.textContent).toContain('rulesetVersion');
  });

  it('resets the fixture', () => {
    clickButtonLabelled('Commission');
    store.advanceTicks(120);
    fixture.detectChanges();

    clickButtonLabelled('Reset fixture');

    expect(store.tick()).toBe(0);
    expect(store.builds().length).toBe(0);
  });
});
