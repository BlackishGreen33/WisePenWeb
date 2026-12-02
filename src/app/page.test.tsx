import { afterEach, test } from '@rstest/core';
import { cleanup, render, screen } from '@testing-library/react';
import Page from './page';

afterEach(cleanup);

test('renders the WisePen heading', () => {
  render(<Page />);
  screen.getByRole('heading', { name: 'WisePen' });
});
