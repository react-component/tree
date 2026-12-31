/* eslint-disable no-undef, react/no-multi-comp, no-console,
react/no-unused-state, react/prop-types, no-return-assign */
import { act, createEvent, fireEvent, render } from '@testing-library/react';
import { spyElementPrototypes } from '@rc-component/util';
import React from 'react';
import Tree, { FieldDataNode, TreeNode, TreeProps } from '../src';
import { spyConsole } from './util';

const delay = timeout =>
  new Promise(resolve => {
    setTimeout(resolve, timeout);
  });

describe('Tree Draggable', () => {
  spyConsole();

  function createTree(props?: Partial<TreeProps>) {
    return (
      <Tree draggable defaultExpandAll {...props}>
        <TreeNode title="parent 1" key="0-0">
          <TreeNode className="dragTarget" title="leaf" key="0-0-0-0" />
          <TreeNode className="dropTarget" title="leaf" key="0-0-0-1" />
        </TreeNode>
      </Tree>
    );
  }

  function fireDragEvent(ele: HTMLElement, eventName: string, data: object = {}) {
    const event = createEvent[eventName](ele);
    Object.keys(data).forEach(key => {
      event[key] = data[key];
    });
    fireEvent(ele, event);
  }

  it('fires dragStart event', () => {
    const onDragStart = jest.fn();
    const { container } = render(createTree({ onDragStart }));
    const treeNode = container.querySelector('.dragTarget > .rc-tree-node-content-wrapper');
    fireEvent.dragStart(treeNode);
    const event = onDragStart.mock.calls[0][0];
    expect(event.node).toEqual(
      expect.objectContaining({
        key: '0-0-0-0',
      }),
    );
  });

  it('preserves text data set by onDragStart', () => {
    const data = new Map<string, string>();
    const dataTransfer = {
      setData: jest.fn((type: string, value: string) => data.set(type, value)),
      getData: jest.fn((type: string) => data.get(type) || ''),
    };
    const onDragStart = jest.fn(({ event }) => {
      event.dataTransfer.setData('text/plain', 'custom drag data');
    });
    const { container } = render(createTree({ onDragStart }));
    const treeNode = container.querySelector(
      '.dragTarget > .rc-tree-node-content-wrapper',
    ) as HTMLElement;
    const event = createEvent.dragStart(treeNode);
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });

    fireEvent(treeNode, event);

    expect(dataTransfer.setData.mock.calls).toEqual([
      ['text/plain', ''],
      ['text/plain', 'custom drag data'],
    ]);
    expect(dataTransfer.getData('text/plain')).toBe('custom drag data');
  });

  it('fires dragEnter event', async () => {
    const onDragEnter = jest.fn();
    const { container } = render(createTree({ onDragEnter }));

    fireEvent.dragStart(container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));

    // Not trigger self
    fireEvent.dragEnter(container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));

    await act(async () => {
      await delay(900);
    });
    expect(onDragEnter).not.toHaveBeenCalled();

    fireEvent.dragEnter(container.querySelector('.dropTarget'));
    expect(onDragEnter).toHaveBeenCalled();

    await act(async () => {
      await delay(900);
    });
    const event = onDragEnter.mock.calls[0][0];
    expect(event.node.key).toEqual('0-0-0-1');
    expect(event.expandedKeys).toEqual(['0-0']);
    expect(onDragEnter).toHaveBeenCalledTimes(1);
  });

  it('cancels delayed drag expansion on unmount', () => {
    jest.useFakeTimers();
    try {
      const onExpand = jest.fn();
      const { container, unmount } = render(createTree({ onExpand }));

      fireEvent.dragStart(container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));
      fireEvent.dragEnter(container.querySelector('.dropTarget'));
      unmount();

      act(() => {
        jest.advanceTimersByTime(800);
      });

      expect(onExpand).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('ignores delayed drag expansion after drag end', () => {
    jest.useFakeTimers();
    try {
      const onExpand = jest.fn();
      const { container } = render(createTree({ onExpand }));

      const dragTarget = container.querySelector('.dragTarget > .rc-tree-node-content-wrapper');
      fireEvent.dragStart(dragTarget);
      fireEvent.dragEnter(container.querySelector('.dropTarget'));
      fireEvent.dragEnd(dragTarget);

      act(() => {
        jest.advanceTimersByTime(800);
      });

      expect(onExpand).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('fires dragOver event', () => {
    const onDragOver = jest.fn();
    const { container } = render(createTree({ onDragOver }));
    fireEvent.dragStart(container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));
    fireEvent.dragOver(container.querySelector('.dropTarget'));
    const event = onDragOver.mock.calls[0][0];
    expect(event.node).toEqual(
      expect.objectContaining({
        key: '0-0-0-1',
      }),
    );
  });

  it('fires dragLeave event', () => {
    const onDragLeave = jest.fn();
    const { container } = render(createTree({ onDragLeave }));
    fireEvent.dragLeave(container.querySelector('.dropTarget'));
    const event = onDragLeave.mock.calls[0][0];
    expect(event.node).toEqual(
      expect.objectContaining({
        key: '0-0-0-1',
      }),
    );
  });

  it('fires drop event', () => {
    const onDrop = jest.fn();
    const { container } = render(createTree({ onDrop }));
    fireEvent.dragStart(container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));
    fireEvent.dragEnter(container.querySelector('.dropTarget'));
    fireEvent.dragOver(container.querySelector('.dropTarget'));
    fireEvent.drop(container.querySelector('.dropTarget'));
    const event = onDrop.mock.calls[0][0];
    expect(event.node).toEqual(expect.objectContaining({ key: '0-0-0-1' }));
    expect(event.dragNode).toEqual(expect.objectContaining({ key: '0-0-0-0' }));
    expect(event.dragNodesKeys).toEqual(['0-0-0-0']);
  });

  it('fires dropEnd event', () => {
    const onDragEnd = jest.fn();
    const { container } = render(createTree({ onDragEnd }));
    fireEvent.dragEnd(container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));
    const event = onDragEnd.mock.calls[0][0];
    expect(event.node).toEqual(
      expect.objectContaining({
        key: '0-0-0-0',
      }),
    );
  });

  it('do not throw error when drag into another non-drag-able tree', () => {
    const { container } = render(
      <>
        <div className="tree1">{createTree()}</div>
        <div className="tree2">{createTree({ draggable: false })}</div>
      </>,
    );

    const dragTree = container.querySelector('.tree1');
    const normalTree = container.querySelector('.tree2');

    fireEvent.dragStart(dragTree.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));
    fireEvent.dragEnter(normalTree.querySelector('.dropTarget'));
    fireEvent.dragOver(normalTree.querySelector('.dropTarget'));
    fireEvent.drop(normalTree.querySelector('.dropTarget'));
  });

  describe('full steps', () => {
    function dropTarget(targetSelector: string) {
      return new Promise<void>(resolve => {
        const { container } = render(
          <Tree draggable={() => true} defaultExpandAll onExpand={() => {}}>
            <TreeNode key="0-0" className="dragTarget">
              <TreeNode key="0-0-0" className="dragTargetChild" />
            </TreeNode>
            <TreeNode key="0-1">
              <TreeNode key="0-1-0" />
            </TreeNode>
            <TreeNode key="0-2" className="dropTarget">
              <TreeNode key="0-2-0" />
            </TreeNode>
          </Tree>,
        );

        fireEvent.dragStart(container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));

        // 1. Move into target (first in the middle of the node)
        fireEvent.dragEnter(container.querySelector(targetSelector), { clientY: 10 });
        setTimeout(() => {
          fireEvent.dragOver(container.querySelector(targetSelector), { clientY: 999 });

          // 2. Move out of target
          fireEvent.dragLeave(container.querySelector(targetSelector));

          // 3. Move in again
          fireEvent.dragEnter(container.querySelector(targetSelector), { clientY: 0 });

          setTimeout(() => {
            fireEvent.dragOver(container.querySelector(targetSelector), { clientY: 999 });

            // 4. Drop
            fireEvent.drop(container.querySelector(targetSelector));
            fireEvent.dragEnd(container.querySelector('.dragTarget'));

            resolve();
          }, 1000);
        }, 10);
      });
    }

    let domSpy;
    beforeEach(() => {
      domSpy = spyElementPrototypes(HTMLElement, {
        offsetWidth: {
          get() {
            return 24;
          },
        },
        getBoundingClientRect: jest.fn(() => ({
          width: 100,
          height: 20,
          top: 0,
          left: 0,
          bottom: 20,
          right: 100,
        })),
      });
    });

    afterEach(() => {
      domSpy.mockRestore();
    });

    it('self', () => dropTarget('div.dragTarget'));

    it('target', () => dropTarget('div.dropTarget'));
  });

  describe('new drop logic', () => {
    let domSpy;
    beforeEach(() => {
      domSpy = spyElementPrototypes(HTMLElement, {
        getBoundingClientRect: () => ({
          width: 100,
          height: 20,
          top: 0,
          left: 0,
          bottom: 20,
          right: 100,
        }),
        offsetWidth: {
          get() {
            return 24;
          },
        },
      });
    });

    afterEach(() => {
      domSpy.mockRestore();
    });

    describe('delayed drag expansion', () => {
      beforeEach(() => {
        jest.useFakeTimers();
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      async function advance(ms: number) {
        await act(async () => {
          jest.advanceTimersByTime(ms);
        });
      }

      const upper = { clientX: 50, clientY: 2 };
      const lower = { clientX: 50, clientY: 18 };
      const inside = { clientX: 90, clientY: 18 };

      function hoverRow(lazy = false, props: Partial<TreeProps> = {}) {
        const ref = React.createRef<Tree>();
        const onDragEnter = jest.fn();
        const onDragOver = jest.fn();
        const onExpand = jest.fn();
        const loadData = jest.fn(() => Promise.resolve());
        const { getByText } = render(
          <Tree
            ref={ref}
            draggable
            expandedKeys={[]}
            treeData={[
              { key: 'source', title: 'source' },
              { key: 'blocked', title: 'A' },
              { key: 0, title: 'B', children: lazy ? undefined : [{ key: 'child' }] },
            ]}
            allowDrop={({ dropNode }) => dropNode.key !== 'blocked'}
            onDragEnter={onDragEnter}
            onDragOver={onDragOver}
            onExpand={onExpand}
            loadData={lazy ? loadData : undefined}
            {...props}
          />,
        );
        const source = getByText('source');
        fireDragEvent(source, 'dragStart', { clientX: 50 });
        return { ref, source, row: getByText('B'), onDragEnter, onDragOver, onExpand, loadData };
      }

      it.each([true, false])(
        'rechecks the latest gap pointing back to the source (allowed=%s)',
        async allowed => {
          const onExpand = jest.fn();
          const treeData = [
            { key: 0, title: 'source' },
            { key: 'folder', title: 'folder', children: [{ key: 'child', title: 'child' }] },
          ];
          const tree = (allowDrop: TreeProps['allowDrop']) => (
            <Tree draggable treeData={treeData} allowDrop={allowDrop} onExpand={onExpand} />
          );
          const { getByText, queryByText, rerender } = render(tree(() => true));
          const row = getByText('folder');
          fireDragEvent(getByText('source'), 'dragStart', { clientX: 50 });
          fireDragEvent(row, 'dragEnter', inside);
          await advance(400);
          fireDragEvent(row, 'dragOver', upper);
          rerender(
            tree(({ dropNode, dropPosition }) =>
              allowed ? dropNode.key === 0 && dropPosition === 1 : dropNode.key === 'folder',
            ),
          );
          await advance(399);
          expect(onExpand).not.toHaveBeenCalled();
          await advance(1);
          expect(onExpand).toHaveBeenCalledTimes(allowed ? 1 : 0);
          expect(!!queryByText('child')).toBe(allowed);
        },
      );

      it.each([false, true])(
        'only navigates existing children on gap-only hover (lazy=%s)',
        async lazy => {
          const { row, onExpand, loadData } = hoverRow(lazy, {
            allowDrop: ({ dropPosition }) => dropPosition !== 0,
          });
          fireDragEvent(row, 'dragEnter', lower);
          await advance(800);
          expect(onExpand).toHaveBeenCalledTimes(lazy ? 0 : 1);
          expect(loadData).not.toHaveBeenCalled();
        },
      );

      it('waits for a fresh hover delay after motion blocks lazy expansion', async () => {
        const { ref, row, onDragOver, onExpand, loadData } = hoverRow(true, {
          loadedKeys: [],
          allowDrop: ({ dropPosition }) => dropPosition === 0,
        });
        await advance(0);
        fireDragEvent(row, 'dragEnter', inside);
        act(() => ref.current.onListChangeStart());
        await advance(800);
        expect(onExpand).not.toHaveBeenCalled();
        expect(loadData).not.toHaveBeenCalled();

        act(() => ref.current.onListChangeEnd());
        await advance(1000);
        expect(onExpand).not.toHaveBeenCalled();
        fireDragEvent(row, 'dragOver', inside);
        await advance(799);
        expect(onExpand).not.toHaveBeenCalled();
        expect(loadData).not.toHaveBeenCalled();
        await advance(1);
        expect(onExpand).toHaveBeenCalledTimes(1);
        expect(onExpand.mock.calls[0][1].nativeEvent).toBe(
          onDragOver.mock.calls[0][0].event.nativeEvent,
        );
        fireDragEvent(row, 'dragOver', inside);
        await advance(800);
        expect(onExpand).toHaveBeenCalledTimes(1);
        expect(loadData).toHaveBeenCalledTimes(1);
      });

      it.each([false, true])('restarts the delay on the same row (lazy=%s)', async lazy => {
        const { row, onDragEnter, onDragOver, onExpand, loadData } = hoverRow(lazy);
        fireDragEvent(row, 'dragEnter', lower);
        await advance(400);
        fireDragEvent(row, 'dragOver', upper);
        await advance(800);
        expect(onExpand).not.toHaveBeenCalled();
        expect(loadData).not.toHaveBeenCalled();

        fireDragEvent(row, 'dragOver', lower);
        const { nativeEvent } = onDragOver.mock.calls[0][0].event;
        await advance(799);
        fireDragEvent(row, 'dragOver', lower);
        expect(onExpand).not.toHaveBeenCalled();
        expect(loadData).not.toHaveBeenCalled();
        await advance(1);
        expect(onExpand).toHaveBeenCalledWith([0], expect.objectContaining({ expanded: true }));
        expect(onExpand.mock.calls[0][1].nativeEvent).toBe(nativeEvent);

        fireDragEvent(row, 'dragOver', lower);
        fireDragEvent(row, 'dragOver', upper);
        fireDragEvent(row, 'dragOver', lower);
        await advance(800);
        expect(onExpand).toHaveBeenCalledTimes(1);
        expect(loadData).toHaveBeenCalledTimes(lazy ? 1 : 0);
        expect(onDragEnter).toHaveBeenCalledTimes(1);
        expect(onDragOver).toHaveBeenCalledTimes(4);
      });

      it.each([false, true])(
        'keeps the original delay across child transitions without relatedTarget (lazy=%s)',
        async lazy => {
          const onDragLeave = jest.fn();
          const { row: title, onExpand, loadData } = hoverRow(lazy, { onDragLeave });
          const wrapper = title.parentElement;
          fireDragEvent(title, 'dragEnter', inside);
          await advance(300);
          fireDragEvent(wrapper, 'dragEnter', inside);
          fireDragEvent(title, 'dragLeave', { relatedTarget: null });
          await advance(300);
          fireDragEvent(title, 'dragEnter', inside);
          fireDragEvent(wrapper, 'dragLeave', { relatedTarget: null });
          expect(onDragLeave).toHaveBeenCalledTimes(2);

          await advance(199);
          expect(onExpand).not.toHaveBeenCalled();
          expect(loadData).not.toHaveBeenCalled();
          await advance(1);
          expect(onExpand).toHaveBeenCalledWith([0], expect.objectContaining({ expanded: true }));
          expect(loadData).toHaveBeenCalledTimes(lazy ? 1 : 0);

          fireDragEvent(wrapper, 'dragEnter', inside);
          fireDragEvent(title, 'dragLeave', { relatedTarget: null });
          await advance(800);
          expect(onExpand).toHaveBeenCalledTimes(1);
          expect(loadData).toHaveBeenCalledTimes(lazy ? 1 : 0);
        },
      );

      it.each(['latest target', 'outside row', 'window', 'detached target'])(
        'cancels expansion on dragLeave after a child transition (%s)',
        async scenario => {
          const { row, source, onExpand, loadData } = hoverRow(true);
          const child = row.appendChild(document.createElement('span'));
          fireDragEvent(row, 'dragEnter', inside);
          fireDragEvent(child, 'dragEnter', inside);
          if (scenario === 'latest target') {
            fireDragEvent(row, 'dragLeave', { relatedTarget: null });
            fireDragEvent(child, 'dragLeave', { relatedTarget: null });
          } else if (scenario === 'detached target') {
            child.remove();
            fireDragEvent(row, 'dragLeave', { relatedTarget: null });
          } else {
            const relatedTarget = scenario === 'window' ? window : source;
            fireDragEvent(row, 'dragLeave', { relatedTarget });
          }
          await advance(800);
          expect(onExpand).not.toHaveBeenCalled();
          expect(loadData).not.toHaveBeenCalled();
        },
      );

      it('starts on the first allowed over after a blocked enter', async () => {
        const { row, onDragEnter, onExpand } = hoverRow();
        fireDragEvent(row, 'dragEnter', upper);
        fireDragEvent(row, 'dragOver', upper);
        await advance(800);
        expect(onExpand).not.toHaveBeenCalled();
        fireDragEvent(row, 'dragOver', lower);
        fireDragEvent(row, 'dragLeave', { relatedTarget: row });
        await advance(800);
        expect(onExpand).toHaveBeenCalledTimes(1);
        expect(onDragEnter).not.toHaveBeenCalled();
      });

      it.each(['dragLeave', 'drop', 'dragStart'])(
        'cancels a restarted delay on %s',
        async action => {
          const { source, row, onExpand, loadData } = hoverRow(true);
          fireDragEvent(row, 'dragEnter', upper);
          fireDragEvent(row, 'dragOver', lower);
          fireDragEvent(action === 'dragStart' ? source : row, action);
          fireDragEvent(row, 'dragOver', lower);
          await advance(800);
          expect(onExpand).not.toHaveBeenCalled();
          expect(loadData).not.toHaveBeenCalled();
        },
      );

      function dragEnterTarget(isLeaf?: boolean) {
        const onExpand = jest.fn();
        const loadData = jest.fn(() => Promise.resolve());
        const props = { draggable: true, onExpand, loadData };

        function Demo(overrides: Partial<TreeProps>) {
          const [loaded, setLoaded] = React.useState(false);
          const children = loaded ? [{ key: 'child', title: 'child' }] : undefined;
          const treeData = [
            { key: 'source', title: 'source' },
            { key: 'target', title: 'target', isLeaf, children },
          ];
          return (
            <Tree {...props} treeData={treeData} onLoad={() => setLoaded(true)} {...overrides} />
          );
        }

        const { getByText, rerender } = render(<Demo />);
        const update = (next: Partial<TreeProps>) => rerender(<Demo {...next} />);
        fireEvent.dragStart(getByText('source'));
        fireEvent.dragEnter(getByText('target'));
        return { getByText, onExpand, loadData, update };
      }

      it.each([false, undefined])('loads after 800ms with isLeaf=%s', async isLeaf => {
        const { getByText, onExpand, loadData } = dragEnterTarget(isLeaf);
        await advance(799);
        expect(onExpand).not.toHaveBeenCalled();
        expect(loadData).not.toHaveBeenCalled();

        await advance(1);
        expect(onExpand).toHaveBeenCalledWith(
          ['target'],
          expect.objectContaining({ expanded: true }),
        );
        expect(loadData).toHaveBeenCalledTimes(1);
        expect(loadData).toHaveBeenCalledWith(expect.objectContaining({ key: 'target' }));
        expect(getByText('child')).toBeInTheDocument();
      });

      it('does not expand after leaving the target', async () => {
        const { getByText, onExpand, loadData } = dragEnterTarget();
        fireEvent.dragLeave(getByText('target'));
        await advance(800);
        expect(onExpand).not.toHaveBeenCalled();
        expect(loadData).not.toHaveBeenCalled();
      });

      it('does not expand a leaf', async () => {
        const { onExpand, loadData } = dragEnterTarget(true);
        await advance(800);
        expect(onExpand).not.toHaveBeenCalled();
        expect(loadData).not.toHaveBeenCalled();
      });

      it.each([{ loadedKeys: ['target'] }, { treeData: [] }, { allowDrop: () => false }])(
        'rechecks the target after props change to %p during the delay',
        async props => {
          const { onExpand, loadData, update } = dragEnterTarget();
          update(props);
          await advance(800);
          expect(onExpand).not.toHaveBeenCalled();
          expect(loadData).not.toHaveBeenCalled();
        },
      );

      function renderControlledTree() {
        const onExpand = jest.fn();
        const loadData = jest.fn(() => delay(100));
        const treeData = [
          { key: 'source', title: 'source' },
          { key: 'parent', title: 'parent', children: [{ key: 'child', title: 'child' }] },
        ];
        const props = { draggable: true, treeData, loadData };

        function Demo() {
          const [keys, setKeys] = React.useState<React.Key[]>(['parent']);
          const handleExpand = (next: React.Key[]) => {
            onExpand(next);
            setKeys(next);
          };
          return <Tree {...props} expandedKeys={keys} onExpand={handleExpand} />;
        }

        return { ...render(<Demo />), onExpand, loadData };
      }

      it('does not load a descendant when the drop target shifts to its parent', async () => {
        const { getByText, getByRole, onExpand, loadData } = renderControlledTree();
        fireDragEvent(getByText('parent'), 'dragStart', { clientX: 150 });
        const position = { clientX: 50, clientY: 18 };
        fireDragEvent(getByText('child'), 'dragEnter', position);
        fireDragEvent(getByText('child'), 'dragOver', position);
        expect(getByRole('treeitem', { name: 'parent' })).toHaveClass('drop-target');

        await advance(800);
        expect(loadData).not.toHaveBeenCalled();
        expect(onExpand).not.toHaveBeenCalled();
      });

      it('keeps a controlled parent collapsed when the hovered child finishes loading', async () => {
        const { getByText, queryByText, getByRole, onExpand, loadData } = renderControlledTree();
        fireEvent.dragStart(getByText('source'));
        fireEvent.dragEnter(getByText('child'));
        await advance(800);
        expect(onExpand).toHaveBeenCalledWith(['parent', 'child']);
        expect(getByRole('treeitem', { name: 'child', expanded: true })).toBeInTheDocument();
        expect(loadData).toHaveBeenCalledTimes(1);

        fireEvent.dragEnd(getByText('source'));
        const parent = getByRole('treeitem', { name: 'parent' });
        fireEvent.click(parent.querySelector('.rc-tree-switcher'));
        expect(queryByText('child')).toBeNull();
        await advance(100);
        expect(queryByText('child')).toBeNull();
        expect(loadData).toHaveBeenCalledTimes(1);
      });
    });

    (['ltr', 'rtl'] as const).forEach(dir => {
      const base = dir === 'ltr' ? 1 : -1;

      describe(dir, () => {
        it('drops before the first child of an expanded node', () => {
          const onDrop = jest.fn();
          const allowDrop = jest.fn(() => true);
          const { container } = render(
            <Tree draggable defaultExpandAll onDrop={onDrop} allowDrop={allowDrop} direction={dir}>
              <TreeNode key="0-0">
                <TreeNode key="0-0-0" className="dropTarget" />
                <TreeNode key="0-0-1" className="dragTarget" />
              </TreeNode>
            </Tree>,
          );

          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            { clientX: base * 500, clientY: 20 },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            { clientX: base * 500, clientY: 0 },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            { clientX: base * 500, clientY: 0 },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));

          expect(onDrop).toHaveBeenCalledWith(
            expect.objectContaining({
              node: expect.objectContaining({ key: '0-0-0' }),
              dropToGap: true,
              dropPosition: -1,
            }),
          );
          expect(allowDrop).toHaveBeenCalledWith(
            expect.objectContaining({
              dropNode: expect.objectContaining({ key: '0-0-0' }),
              dropPosition: -1,
            }),
          );
        });

        it('not allow cross level dnd on expanded nodes', () => {
          const onDrop = jest.fn();
          const { container } = render(
            <Tree draggable onDrop={onDrop} direction={dir} expandedKeys={['0-0', '0-1', '0-1-0']}>
              <TreeNode key="0-0">
                <TreeNode key="0-0-0" className="dropTarget1">
                  <TreeNode key="0-0-0-0" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-1">
                <TreeNode key="0-1-0" className="dropTarget2">
                  <TreeNode key="0-1-0-0" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-2" className="dragTarget" />
            </Tree>,
          );

          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );

          fireDragEvent(
            container.querySelector('.dropTarget1 > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );

          fireDragEvent(
            container.querySelector('.dropTarget1 > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );

          fireEvent.drop(container.querySelector('.dropTarget1 > .rc-tree-node-content-wrapper'));

          // insert after 0-0, since 0-0-0 is not expanded
          expect(onDrop.mock.calls[0][0].node.key).toEqual('0-0');
          expect(onDrop.mock.calls[0][0].dropPosition).toEqual(1);

          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );

          fireDragEvent(
            container.querySelector('.dropTarget2 > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );

          fireDragEvent(
            container.querySelector('.dropTarget2 > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );

          fireEvent.drop(container.querySelector('.dropTarget2 > .rc-tree-node-content-wrapper'));

          // insert into 0-1-0, since it is expanded, do not allow cross level dnd
          expect(onDrop.mock.calls[1][0].node.key).toEqual('0-1-0');
          expect(onDrop.mock.calls[1][0].dropPosition).toEqual(0);
        });

        it('allowDrop all nodes', () => {
          const onDrop = jest.fn();
          const { container } = render(
            <Tree draggable defaultExpandAll onDrop={onDrop} direction={dir}>
              <TreeNode key="0-0" className="dragTargetParent">
                <TreeNode key="0-0-0" className="dragTarget">
                  <TreeNode key="0-0-0-0" className="dragTargetChild" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-1">
                <TreeNode key="0-1-0">
                  <TreeNode key="0-1-0-0" className="dropTarget" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-2" />
            </Tree>,
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 400,
              clientY: 500,
            },
          );

          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );

          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );

          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));

          expect(onDrop.mock.calls[0][0].node.key).toEqual('0-1-0-0');
          // (in ltr) drag from right to left, should be insert after, so drop position is 1
          expect(onDrop.mock.calls[0][0].dropPosition).toEqual(1);

          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );

          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 500,
              clientY: 600,
            },
          );

          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 500,
              clientY: 600,
            },
          );

          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));

          expect(onDrop.mock.calls[1][0].node.key).toEqual('0-1-0-0');
          expect(onDrop.mock.calls[1][0].dropPosition).toEqual(1);

          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 550,
              clientY: 600,
            },
          );

          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 550,
              clientY: 600,
            },
          );

          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop.mock.calls[2][0].node.key).toEqual('0-1-0-0');
          expect(onDrop.mock.calls[2][0].dropPosition).toEqual(0);

          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 600,
              clientY: 600,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 600,
              clientY: 600,
            },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop.mock.calls[2][0].node.key).toEqual('0-1-0-0');
          expect(onDrop.mock.calls[2][0].dropPosition).toEqual(0);
        });

        it('allowDrop no node', () => {
          const onDrop = jest.fn();
          const { container } = render(
            <Tree
              draggable
              defaultExpandAll
              onDrop={onDrop}
              allowDrop={() => false}
              direction={dir}
            >
              <TreeNode key="0-0" className="dragTargetParent">
                <TreeNode key="0-0-0" className="dragTarget">
                  <TreeNode key="0-0-0-0" className="dragTargetChild" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-1">
                <TreeNode key="0-1-0" className="dropTargetParent">
                  <TreeNode key="0-1-0-0" className="dropTarget" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-2" />
            </Tree>,
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTargetParent > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTargetParent > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );
          fireEvent.drop(
            container.querySelector('.dropTargetParent > .rc-tree-node-content-wrapper'),
          );
          // not allow any dropPosition except 0 on expanded node
          expect(onDrop).not.toHaveBeenCalled();

          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop).not.toHaveBeenCalled();

          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 500,
              clientY: 600,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 500,
              clientY: 600,
            },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop).not.toHaveBeenCalled();

          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 550,
              clientY: 600,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 550,
              clientY: 600,
            },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop).not.toHaveBeenCalled();

          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 600,
              clientY: 600,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 600,
              clientY: 600,
            },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop).not.toHaveBeenCalled();
        });

        it('drop to top half of first node', () => {
          const onDrop = jest.fn();
          const { container } = render(
            <Tree draggable defaultExpandAll onDrop={onDrop} direction={dir}>
              <TreeNode key="0-1" className="dropTarget">
                <TreeNode key="0-1-0">
                  <TreeNode key="0-1-0-0" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-0" className="dragTargetParent">
                <TreeNode key="0-0-0" className="dragTarget">
                  <TreeNode key="0-0-0-0" className="dragTargetChild" />
                </TreeNode>
              </TreeNode>
            </Tree>,
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 400,
              clientY: 0,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 400,
              clientY: -1000,
            },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop.mock.calls[0][0].node.key).toEqual('0-1');
          expect(onDrop.mock.calls[0][0].dropPosition).toEqual(-1);
        });

        it('can drop on its direct parent', () => {
          const onDrop = jest.fn();
          const { container } = render(
            <Tree draggable defaultExpandAll onDrop={onDrop} direction={dir}>
              <TreeNode key="0-1" className="dropTarget">
                <TreeNode key="0-1-0">
                  <TreeNode key="0-1-0-0" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-0" className="dragTargetParent">
                <TreeNode key="0-0-0" className="dragTarget">
                  <TreeNode key="0-0-0-0" className="dragTargetChild" />
                </TreeNode>
              </TreeNode>
            </Tree>,
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dragTargetParent > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dragTargetParent > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireEvent.drop(
            container.querySelector('.dragTargetParent > .rc-tree-node-content-wrapper'),
          );
          expect(onDrop).toHaveBeenCalled();
        });

        it('cover window dragend & componentWillUnmount', () => {
          const { container, unmount } = render(
            <Tree draggable defaultExpandAll direction={dir}>
              <TreeNode key="0-1" className="dropTarget">
                <TreeNode key="0-1-0">
                  <TreeNode key="0-1-0-0" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-0" className="dragTargetParent">
                <TreeNode key="0-0-0" className="dragTarget">
                  <TreeNode key="0-0-0-0" className="dragTargetChild" />
                </TreeNode>
              </TreeNode>
            </Tree>,
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          window.dispatchEvent(new Event('dragend'));
          unmount();
        });

        it('dragover first half of non-first child', () => {
          const onDrop = jest.fn();
          const { container } = render(
            <Tree draggable defaultExpandAll onDrop={onDrop} direction={dir}>
              <TreeNode key="0-0" className="dragTargetParent">
                <TreeNode key="0-0-0" className="dragTarget">
                  <TreeNode key="0-0-0-0" className="dragTargetChild" />
                </TreeNode>
                <TreeNode key="0-0-1" />
                <TreeNode key="0-0-2" className="dropTarget" />
              </TreeNode>
            </Tree>,
          );
          // wrapper.find('.dragTarget > .rc-tree-node-content-wrapper').simulate('dragStart', {
          //   clientX: base * 500,
          //   clientY: 500,
          // });
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          // wrapper.find('.dropTarget > .rc-tree-node-content-wrapper').simulate('dragEnter', {
          //   clientX: base * 500,
          //   clientY: 1,
          // });
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 500,
              clientY: 1,
            },
          );
          // wrapper.find('.dropTarget > .rc-tree-node-content-wrapper').simulate('dragOver', {
          //   clientX: base * 500,
          //   clientY: 1,
          // });
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 500,
              clientY: 1,
            },
          );
          // wrapper.find('.dropTarget > .rc-tree-node-content-wrapper').simulate('drop');
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop.mock.calls[0][0].node.key).toEqual('0-0-1');
          expect(onDrop.mock.calls[0][0].dropPosition).toEqual(2);
        });

        it('dragover self', () => {
          const onDrop = jest.fn();
          const { container } = render(
            <Tree draggable defaultExpandAll onDrop={onDrop} direction={dir}>
              <TreeNode key="0-1" className="dropTarget">
                <TreeNode key="0-1-0">
                  <TreeNode key="0-1-0-0" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-0" className="dragTargetParent">
                <TreeNode key="0-0-0" className="dragTarget">
                  <TreeNode key="0-0-0-0" className="dragTargetChild" />
                </TreeNode>
              </TreeNode>
            </Tree>,
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 400,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 600,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 600,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 600,
              clientY: 500,
            },
          );
          fireEvent.drop(container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop).not.toHaveBeenCalled();
        });

        it('not allowDrop on node which has children', () => {
          const onDrop = jest.fn();
          const allowDrop = ({ dropNode, dropPosition }) => {
            if (!dropNode.children) {
              if (dropPosition === 0) return false;
            }
            return true;
          };
          const { container } = render(
            <Tree draggable defaultExpandAll allowDrop={allowDrop} onDrop={onDrop} direction={dir}>
              <TreeNode key="0-0" className="dragTarget">
                <TreeNode key="0-0-0" className="dragTargetChild" />
              </TreeNode>
              <TreeNode key="0-1">
                <TreeNode key="0-1-0">
                  <TreeNode key="0-1-0-0" className="dropTarget" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-2" />
            </Tree>,
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 400,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop.mock.calls[0][0].node.key).toEqual('0-1-0-0');
          // (in ltr) drag from right to left, should be insert after, so drop position is 1
          expect(onDrop.mock.calls[0][0].dropPosition).toEqual(1);
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 500,
              clientY: 600,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 500,
              clientY: 600,
            },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop.mock.calls[1][0].node.key).toEqual('0-1-0-0');
          expect(onDrop.mock.calls[1][0].dropPosition).toEqual(1);
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 550,
              clientY: 600,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 550,
              clientY: 600,
            },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop.mock.calls[2][0].node.key).toEqual('0-1-0-0');
          expect(onDrop.mock.calls[2][0].dropPosition).toEqual(1);
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 500,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 600,
              clientY: 600,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 600,
              clientY: 600,
            },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop.mock.calls[2][0].node.key).toEqual('0-1-0-0');
          expect(onDrop.mock.calls[2][0].dropPosition).toEqual(1);
        });

        it('allowDrop should pass dragNode and dropNode', () => {
          const onDrop = jest.fn();
          const allowDrop = jest.fn();
          const { container } = render(
            <Tree draggable defaultExpandAll allowDrop={allowDrop} onDrop={onDrop} direction={dir}>
              <TreeNode key="0-0" className="dragTarget">
                <TreeNode key="0-0-0" className="dragTargetChild" />
              </TreeNode>
              <TreeNode key="0-1">
                <TreeNode key="0-1-0">
                  <TreeNode key="0-1-0-0" className="dropTarget" />
                </TreeNode>
              </TreeNode>
              <TreeNode key="0-2" />
            </Tree>,
          );
          fireDragEvent(
            container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'),
            'dragStart',
            {
              clientX: base * 400,
              clientY: 500,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragEnter',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );
          fireDragEvent(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
            'dragOver',
            {
              clientX: base * 400,
              clientY: 600,
            },
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(allowDrop.mock.calls[0][0].dragNode.key).toEqual('0-0');
          expect(allowDrop.mock.calls[0][0].dropNode.key).toEqual('0-1-0-0');
        });

        it('not allow dragging elements outside into tree', () => {
          const onDrop = jest.fn();
          const { container } = render(
            <div>
              <Tree draggable defaultExpandAll onDrop={onDrop} direction={dir}>
                <TreeNode key="0-0">
                  <TreeNode key="0-0-0" className="dropTarget" />
                </TreeNode>
              </Tree>
              <div className="dragTarget">Element outside</div>
            </div>,
          );
          fireEvent.dragStart(container.querySelector('.dragTarget'));
          fireEvent.dragEnter(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
          );
          fireEvent.dragOver(
            container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'),
          );
          fireEvent.drop(container.querySelector('.dropTarget > .rc-tree-node-content-wrapper'));
          expect(onDrop).not.toHaveBeenCalled();
        });
      });
    });
  });

  it('render handler', () => {
    const { container } = render(
      <Tree
        draggable={{
          icon: <span className="handler" />,
        }}
        defaultExpandAll
        treeData={[
          {
            title: 'Parent',
            key: 'parent',
            children: [
              {
                title: 'Child',
                key: 'child',
              },
            ],
          },
        ]}
      />,
    );

    expect(container.querySelectorAll('.handler')).toHaveLength(2);
  });

  it('not break with fieldNames', () => {
    const onDrop = jest.fn();

    const { container } = render(
      <Tree<FieldDataNode<{ name: string }, 'childList'>>
        draggable
        defaultExpandAll
        onDrop={onDrop}
        treeData={[
          {
            name: 'parent',
            childList: [
              {
                className: 'dragTarget',
                name: 'child 1',
              },
              {
                className: 'dropTarget',
                name: 'child 2',
              },
            ],
          },
        ]}
        fieldNames={{
          children: 'childList',
          title: 'name',
          key: 'name',
        }}
      />,
    );

    fireEvent.dragStart(container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));
    fireDragEvent(container.querySelector('.dropTarget'), 'dragEnter', {
      clientY: -9999999,
    });
    fireEvent.dragOver(container.querySelector('.dropTarget'));
    fireEvent.drop(container.querySelector('.dropTarget'));

    expect(onDrop).toHaveBeenCalled();
  });

  it('not break of other drop node', () => {
    const onDragStart = jest.fn();
    const onDragEnd = jest.fn();
    const { container } = render(
      <div>
        {createTree({ onDragStart, onDragEnd })}
        <div className="test" />
      </div>,
    );
    const treeNode = container.querySelector('.dragTarget > .rc-tree-node-content-wrapper');
    fireEvent.dragStart(treeNode);
    expect(onDragStart).toHaveBeenCalled();

    fireEvent.dragEnd(container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));
    expect(onDragEnd).toHaveBeenCalled();

    // Should not break
    fireEvent.dragEnd(container.querySelector('.test'));
  });

  it('disabled item should have draggable className', () => {
    const { container } = render(
      <Tree draggable defaultExpandAll>
        <TreeNode title="parent 1" key="0-0">
          <TreeNode title="leaf" key="0-0-0" disabled />
          <TreeNode title="leaf" key="0-0-1" />
        </TreeNode>
      </Tree>,
    );
    expect(container.querySelectorAll('.rc-tree-treenode-draggable').length).toBe(3);
  });

  it('not conflict with defaultExpandAll', () => {
    const treeData = [
      {
        key: 1,
        title: 'p1',
        children: [
          {
            key: 2,
            title: 'p2',
            children: [],
            className: 'dropTarget',
          },
        ],
      },
      {
        key: 3,
        title: 'p3',
        children: [],
      },
      {
        key: 4,
        title: 'p4',
        children: [],
        className: 'dragTarget',
      },
    ];

    const { container } = render(createTree({ defaultExpandAll: true, treeData }));
    fireEvent.dragStart(container.querySelector('.dragTarget > .rc-tree-node-content-wrapper'));

    // Drag over
    fireDragEvent(container.querySelector('.dropTarget'), 'dragOver', {
      clientX: -9999999,
    });

    expect(container.querySelector('.drop-target').textContent).toEqual('p1');
  });
});
