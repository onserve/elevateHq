'use client';

import { useState, useMemo, useEffect } from 'react';
import { Search, Filter, Calendar, Flag, Trash2, Clock, Plus, Loader2 } from 'lucide-react';

import { useTasks, useDeleteTask, useTask } from '@/lib/query/use-tasks';
import { PaginatedResponse } from '@/lib/api/server-api-client';
import { Task } from '@/lib/api/service/task-service';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ListPagination } from '@/components/shared/list-pagination';
import { TaskCard } from './task-card';
import { TaskForm } from './task-form';
import { useFeatures } from '@/components/providers/features-provider';

const PAGE_SIZE = 10;

interface TaskListProps {
  initialData: PaginatedResponse<Task>;
}

export function TaskList({ initialData }: TaskListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  // Projects are parked behind a flag: search by project name only when it is on.
  const { projects } = useFeatures();

  const { data } = useTasks({ page, size: PAGE_SIZE }, initialData);
  const deleteTask = useDeleteTask();

  // Fetch full task details when an edit is requested
  const { data: taskDetails, isLoading: isTaskLoading } = useTask(editingTaskId ?? undefined);

  // Deferred dialog: open only once data arrives
  useEffect(() => {
    if (editingTaskId && taskDetails && !isTaskLoading) {
      setIsFormOpen(true);
    }
  }, [editingTaskId, taskDetails, isTaskLoading]);

  // Reset to page 0 whenever search changes
  useEffect(() => { setPage(0); }, [searchQuery]);

  const allTasks = data?.content || initialData?.content || [];

  const filteredTasks = useMemo(() => {
    const query = searchQuery.toLowerCase();

    return allTasks.filter((task) => {
      return (
        task.title.toLowerCase().includes(query) ||
        task.description?.toLowerCase().includes(query) ||
        (projects && task.projectName?.toLowerCase().includes(query))
      );
    });
  }, [allTasks, searchQuery, projects]);

  function openCreate() {
    setEditingTaskId(null);
    setIsFormOpen(true);
  }

  function openEdit(taskId: string) {
    setEditingTaskId(taskId);
    // Dialog will open via useEffect once data is fetched
  }

  function handleDialogClose(open: boolean) {
    if (!open) {
      setIsFormOpen(false);
      setEditingTaskId(null);
    }
  }


  return (
    <div className="space-y-8">
      {/* Search & Toolbar */}
      <div className="flex gap-4 items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={projects ? 'Search tasks or projects...' : 'Search tasks...'}
            className="pl-11 h-11 bg-muted/50 border-0 rounded-lg"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <Button variant="outline" className="h-11">
          <Filter className="mr-2 h-4 w-4" />
          Filter
        </Button>

        <Button onClick={openCreate} className="h-11 px-6 ml-auto">
          <Plus className="mr-2 h-4 w-4" />
          New Task
        </Button>
      </div>

      {/* Task List */}
      <div className="grid gap-3">
        {filteredTasks.length > 0 ? (
          filteredTasks.map((task) => {
            const isLoadingThis = editingTaskId === task.id && isTaskLoading;

            return (
              <TaskCard
                key={task.id}
                task={task}
                onClick={openEdit}
                onDelete={setDeletingTask}
                isLoading={isLoadingThis}
              />
            );
          })
        ) : (
          <div className="py-20 text-center border-2 border-dashed rounded-2xl bg-muted/20">
            <Clock className="h-12 w-12 mx-auto mb-3 text-muted-foreground opacity-50" />
            <p className="text-muted-foreground">No tasks found matching your search.</p>
          </div>
        )}
      </div>

      {/* Pagination */}
      {data && (
        <ListPagination
          data={data}
          onPageChange={setPage}
        />
      )}

      {/* Dialog for Create/Edit Task */}
      <Dialog open={isFormOpen} onOpenChange={handleDialogClose}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingTaskId ? 'Edit Task' : 'Create Task'}</DialogTitle>
          </DialogHeader>

          <TaskForm
            key={editingTaskId ?? 'create'}
            taskData={editingTaskId ? taskDetails : undefined}
            onCancel={() => handleDialogClose(false)}
            onSuccess={() => handleDialogClose(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Dialog for Delete Confirmation */}
      <Dialog open={!!deletingTask} onOpenChange={(open) => !open && setDeletingTask(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Task</DialogTitle>
          </DialogHeader>
          <div className="py-4 text-foreground">
            Are you sure you want to delete the task <span className="font-semibold text-destructive">{deletingTask?.title}</span>? This action cannot be undone.
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="outline" onClick={() => setDeletingTask(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (deletingTask) {
                  deleteTask.mutate(deletingTask.id);
                  setDeletingTask(null);
                }
              }}
            >
              Delete Task
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
