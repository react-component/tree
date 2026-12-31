import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import Tree from '../src';

jest.mock('@rc-component/virtual-list', () => jest.requireActual('@rc-component/virtual-list'));

describe('Tree Virtual', () => {
  it('onNodeRef preserves row measurement and cleans up rows scrolled out of view', async () => {
    const data = Array.from({ length: 100 }, (_, key) => ({ key, title: String(key) }));
    const rows = new Map<number, HTMLDivElement>();
    const { container, getAllByRole } = render(
      <Tree
        treeData={data}
        height={100}
        itemHeight={20}
        onNodeRef={({ key }, element) => {
          rows.set(key, element);
          return () => {
            rows.delete(key);
          };
        }}
      />,
    );

    const firstRow = getAllByRole('treeitem')[0];
    expect(rows.get(0)).toBe(firstRow);
    expect(rows.size).toBeLessThan(data.length);

    // Give the virtual list a measurable row in jsdom.
    const measure = jest.fn(() => 20);
    Object.defineProperties(firstRow, {
      offsetParent: { value: firstRow.parentElement },
      offsetHeight: { get: measure },
    });
    await act(() => Promise.resolve());
    expect(measure).toHaveBeenCalled();

    fireEvent.scroll(container.querySelector('.rc-tree-list-holder'), {
      target: { scrollTop: 800 },
    });
    expect(rows.has(0)).toBe(false);
    expect(rows.get(40)).toBeInTheDocument();
  });

  it('should display all nodes when for nonvirtual tree', () => {
    const data = [];
    for (let i = 0; i < 99; i += 1) {
      data.push({
        key: i,
        title: i,
      });
    }

    const { container } = render(
      <Tree itemHeight={10} height={100} treeData={data} virtual={false} />,
    );

    expect(
      container.querySelector('.rc-tree-list-holder').querySelectorAll('.rc-tree-treenode'),
    ).toHaveLength(99);
  });

  it('should support scrollWidth parameter and show horizontal scroll', () => {  
    const data = [{key: 1, title: 'title'}];
    const { container } = render(
      <Tree treeData={data} virtual={true} scrollWidth={400} itemHeight={20} height={100} />,
    );
    
    expect(container.querySelector('.rc-tree-list-scrollbar-horizontal')).toBeInTheDocument();
  
    jest.useRealTimers();
  });
});
