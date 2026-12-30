import { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import { UploadStatement } from '@/components/documents/upload-statement';
import { Breadcrumb } from '@/components/shared/breadcrumb';

export const metadata: Metadata = {
  title: 'Upload a statement',
};

export default function UploadStatementPage() {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-6 p-4 sm:p-8">
      <Breadcrumb items={[{ label: 'Statements', href: '/statements', icon: ArrowLeft }]} />
      <UploadStatement />
    </div>
  );
}
