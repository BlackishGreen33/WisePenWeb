import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the WisePen heading', () => {
  render(<App />);
  expect(
    screen.getByRole('heading', { name: 'WisePen' })
  ).toBeInTheDocument();
});
