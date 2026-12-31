import { act, fireEvent, render } from '@testing-library/react';
import React from 'react';
import Tree, { type DataNode, FieldDataNode, TreeNode } from '../src';
import { TreeContext } from '../src/contextTypes';
import MotionTreeNode from '../src/MotionTreeNode';
import { getMinimumRangeTransitionRange } from '../src/NodeList';

jest.mock('@rc-component/motion/lib/util/motion', () => {
  const origin = jest.requireActual('@rc-component/motion/lib/util/motion');

  return {
    ...origin,
    supportTransition: () => true,
  };
});

describe('Tree Motion', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('basic', () => {
    const motion = {
      motionName: 'bamboo',
    };
    const { container } = render(
      <Tree motion={motion} height={10000}>
        <TreeNode key="0-0">
          <TreeNode key="0-0-0" />
        </TreeNode>
      </Tree>,
    );

    fireEvent.click(container.querySelector('.rc-tree-switcher'));

    expect(container.querySelector('.bamboo-appear')).toBeTruthy();
  });

  it('hide item', () => {
    const renderTree = (props?: any) => (
      <Tree
        treeData={[{ key: '0-0', children: [{ key: '0-0-0' }] }]}
        expandedKeys={['0-0']}
        motion={{}}
        {...props}
      />
    );

    const { container, rerender } = render(renderTree());

    rerender(renderTree({ expandedKeys: [] }));

    expect(container.querySelector('.bamboo-appear')).toBeFalsy();
  });

  describe('onNodeRef during motion', () => {
    const a = { key: 'A', title: 'A', children: [{ key: 'A1', title: 'A1' }] };
    const b = { key: 'B', title: 'B', children: [{ key: 'B1', title: 'B1' }] };
    const treeData = [a, b];

    function renderTree(expandedKeys: string[], initialData = treeData) {
      const events: string[] = [];
      const rows = new Map<React.Key, HTMLDivElement>();
      const onNodeRef = ({ key, title }: DataNode, element: HTMLDivElement) => {
        expect(rows.has(key)).toBe(false);
        rows.set(key, element);
        events.push(`add ${title}`);
        return () => {
          expect(rows.get(key)).toBe(element);
          rows.delete(key);
          events.push(`remove ${title}`);
        };
      };
      const tree = (keys: string[], data = treeData) => (
        <Tree
          treeData={data}
          expandedKeys={keys}
          motion={{ motionName: 'bamboo' }}
          onNodeRef={onNodeRef}
        />
      );
      const { rerender, getByText, getAllByText, unmount, container } = render(
        tree(expandedKeys, initialData),
      );
      return {
        rows,
        getByText,
        getAllByText,
        unmount,
        takeEvents: () => events.splice(0),
        expand: (keys: string[], data = treeData) => rerender(tree(keys, data)),
        finishMotion: (type: 'appear' | 'enter' | 'leave') => {
          act(() => {
            jest.runAllTimers();
          });
          fireEvent.animationEnd(container.querySelector(`.bamboo-${type}-active`));
        },
      };
    }

    it('cleans up immediately and skips leaving rows until re-expanded', () => {
      const { expand, takeEvents, getByText, finishMotion, unmount } = renderTree(['A']);
      expect(takeEvents()).toEqual(['add A', 'add A1', 'add B']);

      expand([]);
      expect(getByText('A1').closest('.bamboo-leave')).toBeInTheDocument();
      expect(takeEvents()).toEqual(['remove A1']);

      finishMotion('leave');
      expect(takeEvents()).toEqual([]);
      expand(['A']);
      expect(getByText('A1').closest('.bamboo-appear')).toBeInTheDocument();
      expect(takeEvents()).toEqual(['add A1']);

      unmount();
      expect(takeEvents().sort()).toEqual(['remove A', 'remove A1', 'remove B']);
    });

    it('never registers the leaving row when its branch reopens before leave ends', () => {
      const { expand, takeEvents, getByText, rows } = renderTree(['A']);
      expand([]);
      const leaving = getByText('A1').closest('[role="treeitem"]');
      expect(leaving.closest('.bamboo-leave')).toBeInTheDocument();
      expect(takeEvents()).toEqual(['add A', 'add A1', 'add B', 'remove A1']);

      // A child effect can run before NodeList replaces the previous motion range.
      expand(['A']);
      expect(takeEvents()).toEqual(['add A1']);
      expect(rows.get('A1')).not.toBe(leaving);
      expect(rows.get('A1')).toBe(getByText('A1').closest('[role="treeitem"]'));
    });

    const x = { key: 'X', title: 'X' };
    const underA = [
      { ...a, children: [x] },
      { ...b, children: [] },
    ];
    const underB = [
      { ...a, children: [] },
      { ...b, children: [x] },
    ];

    it.each(['leave', 'appear'] as const)(
      'keeps a single ref when X changes parents at the same position during %s',
      type => {
        const { expand, takeEvents, getAllByText, getByText, rows, finishMotion, unmount } =
          renderTree(type === 'leave' ? ['A', 'B'] : ['A'], underA);
        const xEvents = () => takeEvents().filter(event => event.endsWith(' X'));
        const original = rows.get('X');
        expect(xEvents()).toEqual(['add X']);

        // B takes the place of A. Both copies of X share the same object and pos (0-0-0).
        expand(type === 'leave' ? ['B'] : ['A', 'B'], [underB[1], underB[0]]);
        const [ordinary, moving] = getAllByText('X').map(el => el.closest('[role="treeitem"]'));
        expect(ordinary).toBe(original);
        expect(moving.closest(`.bamboo-${type}`)).toBeInTheDocument();
        expect(xEvents()).toEqual(['remove X', 'add X']);
        expect(rows.get('X')).toBe(type === 'leave' ? ordinary : moving);

        finishMotion(type);
        expect(xEvents()).toEqual(type === 'leave' ? [] : ['remove X', 'add X']);
        expect(rows.get('X')).toBe(getByText('X').closest('[role="treeitem"]'));
        unmount();
        expect(xEvents()).toEqual(['remove X']);
        expect(rows.size).toBe(0);
      },
    );

    it('registers only the entering copy when the first child changes during leave', () => {
      const initial = [{ ...a, children: [...a.children, x] }, b];
      const { expand, takeEvents, getByText, getAllByText, rows, finishMotion, unmount } =
        renderTree(['A'], initial);
      const sibling = rows.get('B');
      expect(takeEvents()).toEqual(['add A', 'add A1', 'add X', 'add B']);
      expand([], initial);
      expect(getByText('X').closest('.bamboo-leave')).toBeInTheDocument();
      expect(takeEvents()).toEqual(['remove A1', 'remove X']);

      // The old first child is gone, so the new motion range also includes X.
      expand(['A'], [{ ...a, children: [{ key: 'Y', title: 'Y' }, x] }, b]);
      const [entering, oldRow] = getAllByText('X').map(el => el.closest('[role="treeitem"]'));
      expect(entering.closest('.rc-tree-treenode-motion')).toBeInTheDocument();
      expect(oldRow.closest('.rc-tree-treenode-motion')).toBeNull();
      expect(takeEvents()).toEqual(['remove A', 'add Y', 'add X']);
      expect(rows.has('A')).toBe(false);
      expect(rows.get('X')).toBe(entering);
      expect(rows.has('A1')).toBe(false);
      expect(rows.get('B')).toBe(sibling);

      finishMotion('enter');
      expect(takeEvents()).toEqual(['remove Y', 'remove X', 'add A', 'add Y', 'add X']);
      expect(rows.get('A')).toBe(getByText('A').closest('[role="treeitem"]'));
      expect(rows.get('X')).toBe(getByText('X').closest('[role="treeitem"]'));
      expect(rows.get('Y')).toBe(getByText('Y').closest('[role="treeitem"]'));
      expect(rows.get('B')).toBe(sibling);
      unmount();
      expect(rows.size).toBe(0);
    });

    it.each(['leave', 'appear'] as const)(
      'registers only the current row when the same object moves from A to B during %s',
      type => {
        const { expand, takeEvents, getAllByText, getByText, rows, finishMotion, unmount } =
          renderTree(type === 'leave' ? ['A', 'B'] : ['A'], underA);
        const xEvents = () => takeEvents().filter(event => event.endsWith(' X'));
        expect(xEvents()).toEqual(['add X']);

        expand(type === 'leave' ? ['B'] : ['A', 'B'], underB);
        const [oldRow, currentRow] = getAllByText('X').map(el => el.closest('[role="treeitem"]'));
        expect(oldRow.closest('.rc-tree-treenode-motion') !== null).toBe(type === 'leave');
        expect(currentRow.closest('.rc-tree-treenode-motion') !== null).toBe(type === 'appear');
        expect(xEvents()).toEqual(['remove X', 'add X']);
        expect(rows.get('X')).toBe(currentRow);

        finishMotion(type);
        expect(xEvents()).toEqual(type === 'leave' ? [] : ['remove X', 'add X']);
        expect(rows.get('X')).toBe(getByText('X').closest('[role="treeitem"]'));
        unmount();
        expect(xEvents()).toEqual(['remove X']);
        expect(rows.size).toBe(0);
      },
    );

    it('cleans up the previous motion position when X moves during an unfinished expansion', () => {
      const { expand, takeEvents, getByText, rows } = renderTree([], underA);
      expand(['A'], underA);
      expect(getByText('X').closest('.bamboo-appear')).toBeInTheDocument();
      expect(takeEvents()).toEqual(['add A', 'add B', 'add X']);

      expand(['A', 'B'], underB);
      expect(takeEvents().filter(event => event.endsWith(' X'))).toEqual(['remove X', 'add X']);
      expect(rows.get('X')).toBe(getByText('X').closest('[role="treeitem"]'));
    });

    it('skips stale ordinary rows when another branch expands before leave ends', () => {
      const { expand, takeEvents, getByText, unmount } = renderTree(['A']);
      expand([]);
      expect(getByText('A1').closest('.bamboo-leave')).toBeInTheDocument();
      expect(takeEvents()).toEqual(['add A', 'add A1', 'add B', 'remove A1']);

      expand(['B']);
      expect(getByText('A1').closest('.rc-tree-treenode-motion')).toBeNull();
      expect(getByText('B1').closest('.rc-tree-treenode-motion')).toBeInTheDocument();
      expect(takeEvents()).toEqual(['add B1']);

      unmount();
      expect(takeEvents().sort()).toEqual(['remove A', 'remove B', 'remove B1']);
    });

    it('cleans up old data immediately when a key is reused during expansion', () => {
      const { expand, takeEvents, getByText, finishMotion, unmount } = renderTree([]);
      expand(['A'], [a, { ...b, title: 'new B' }]);
      expect(getByText('B')).toBeInTheDocument();
      expect(takeEvents()).toEqual(['add A', 'add B', 'remove B', 'add A1']);

      finishMotion('appear');
      expect(getByText('new B')).toBeInTheDocument();
      expect(takeEvents()).toEqual(['remove A1', 'add A1', 'add new B']);

      unmount();
      expect(takeEvents().sort()).toEqual(['remove A', 'remove A1', 'remove new B']);
    });
  });

  it('getMinimumRangeTransitionRange', () => {
    const visibleList = getMinimumRangeTransitionRange(
      new Array(100).fill(null).map((_, index) => index) as any,
      true,
      100,
      20,
    );

    expect(visibleList.length < 10).toBeTruthy();
  });

  it('not crash', () => {
    const renderTree = (props?: any) => (
      <Tree
        treeData={[{ key: '0-0', children: [{ key: '0-0-0' }] }]}
        expandedKeys={['0-0']}
        motion={{}}
        {...props}
      />
    );
    const { rerender } = render(renderTree());

    rerender(renderTree({ treeData: [] }));
  });

  it('should not expanded when in motion', () => {
    // const raf = jest
    //   .spyOn(window, 'requestAnimationFrame')
    //   .mockImplementation(fn => window.setTimeout(fn, 16));

    const onExpand = jest.fn();
    const { container } = render(
      <Tree
        onExpand={onExpand}
        motion={{
          motionName: 'bamboo',
          motionDeadline: 1000,
          motionAppear: true,
        }}
      >
        <TreeNode key="0-0">
          <TreeNode key="0-0-0" />
        </TreeNode>
      </Tree>,
    );

    function doExpand() {
      fireEvent.click(container.querySelector('.rc-tree-switcher'));
    }

    // First click should work
    doExpand();
    expect(onExpand).toHaveBeenCalled();
    onExpand.mockReset();

    // Not trigger when in motion
    doExpand();
    expect(onExpand).not.toHaveBeenCalled();
  });

  describe('MotionTreeNode should always trigger motion end', () => {
    it('with motionNodes', () => {
      const onMotionStart = jest.fn();
      const onMotionEnd = jest.fn();
      const { unmount } = render(
        <React.StrictMode>
          <TreeContext.Provider value={{ prefixCls: 'test' } as any}>
            <MotionTreeNode
              motionNodes={[]}
              onMotionStart={onMotionStart}
              onMotionEnd={onMotionEnd}
              motion={{
                motionName: 'bamboo',
              }}
              motionType="hide"
              {...({} as any)} // Ignore TS warning
            />
          </TreeContext.Provider>
        </React.StrictMode>,
      );

      expect(onMotionStart).toHaveBeenCalled();
      expect(onMotionEnd).not.toHaveBeenCalled();

      unmount();
      act(() => {
        jest.runAllTimers();
      });
      expect(onMotionEnd).toHaveBeenCalled();
    });

    it('without motionNodes', () => {
      const onMotionStart = jest.fn();
      const onMotionEnd = jest.fn();
      const { unmount } = render(
        <TreeContext.Provider
          value={
            {
              prefixCls: 'test',
              keyEntities: {},
              dropIndicatorRender: () => null,
            } as any
          }
        >
          <MotionTreeNode
            onMotionStart={onMotionStart}
            onMotionEnd={onMotionEnd}
            isEnd={[false]}
            {...({} as any)} // Ignore TS warning
          />
        </TreeContext.Provider>,
      );

      expect(onMotionStart).not.toHaveBeenCalled();
      expect(onMotionEnd).not.toHaveBeenCalled();

      unmount();
      act(() => {
        jest.runAllTimers();
      });
      expect(onMotionStart).not.toHaveBeenCalled();
      expect(onMotionEnd).not.toHaveBeenCalled();
    });
  });

  it('motion should work well with fieldNames', () => {
    const Demo = () => (
      <Tree<FieldDataNode<{ id: string; name: string }, 'sub'>>
        defaultExpandAll
        fieldNames={{
          title: 'name',
          key: 'id',
          children: 'sub',
        }}
        motion={{
          motionName: 'bamboo',
        }}
        treeData={[
          {
            id: '1',
            name: 'A',
            sub: [
              {
                id: '2',
                name: 'B',
                sub: [],
              },
            ],
          },
        ]}
      />
    );

    const { container } = render(<Demo />);
    expect(container.querySelector('[title="B"]')).toBeTruthy();

    fireEvent.click(container.querySelector('.rc-tree-switcher'));
    act(() => {
      jest.runAllTimers();
    });
    fireEvent.animationEnd(container.querySelector('.bamboo-leave-active'));
    expect(container.querySelector('[title="B"]')).toBeFalsy();
  });

  it('motion should not revert flatten list', () => {
    const renderTree = (props?: any) => (
      <Tree
        motion={{
          motionName: 'little',
        }}
        height={100}
        itemHeight={10}
        treeData={[
          {
            key: 'parent',
            title: 'parent',
            children: [
              {
                key: 'child',
                title: 'child',
              },
            ],
          },
        ]}
        {...props}
      />
    );

    const { container, rerender } = render(renderTree());

    rerender(
      renderTree({
        expandedKeys: ['parent'],
      }),
    );

    for (let i = 0; i < 10; i += 1) {
      act(() => {
        jest.runAllTimers();
      });
    }

    rerender(
      renderTree({
        expandedKeys: ['parent'],
        treeData: [
          {
            key: 'parent',
            title: 'parent2',
            children: [
              {
                key: 'child',
                title: 'child2',
              },
            ],
          },
        ],
      }),
    );

    expect(container.querySelectorAll('span.rc-tree-title')[0].textContent).toEqual('parent2');
    expect(container.querySelectorAll('span.rc-tree-title')[1].textContent).toEqual('child2');
  });

  // https://github.com/ant-design/ant-design/issues/43282
  it('dynamic modify data should stop motion', () => {
    const motion = {
      motionName: 'bamboo',
    };

    const getTreeData = () => [
      {
        title: 'parent',
        key: 'parent',
        children: [
          {
            title: 'child',
            key: 'child',
          },
        ],
      },
    ];

    const oriData = getTreeData();

    const { container, rerender } = render(<Tree motion={motion} treeData={oriData} />);
    rerender(<Tree motion={motion} treeData={oriData} expandedKeys={['parent']} />);

    // Replace `treeData` before motion end
    const onExpand = jest.fn();
    rerender(
      <Tree
        onExpand={onExpand}
        motion={motion}
        treeData={getTreeData()}
        expandedKeys={['parent']}
      />,
    );

    // Delay for clean up
    act(() => {
      jest.advanceTimersByTime(100);
    });

    // Click should trigger event
    fireEvent.click(container.querySelector('.rc-tree-switcher_open'));
    expect(onExpand).toHaveBeenCalled();
  });
});
