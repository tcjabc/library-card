import { Component, type ReactNode } from 'react';

interface ArtFailedProps {
  /** Where it happened, for the console. */
  where: string;
  onFail: () => void;
  children: ReactNode;
}

/**
 * A journey's art chunk failed to load, or to draw: the screen or celebration it's in goes on
 * without it (`onFail`), never a blank app.
 */
export class ArtFailed extends Component<ArtFailedProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(`[${this.props.where}] art`, error);
    this.props.onFail();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
