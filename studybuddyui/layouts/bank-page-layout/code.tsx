export default function BankPageLayout() {
  return (
    <div className="flex h-screen w-full gap-6 bg-white p-6">
      <div className="flex h-full w-[240px] flex-none items-center justify-center rounded-lg bg-[#D9D9D9]">
        <span className="text-sm font-medium text-white">1、科目章节树</span>
      </div>
      <div className="flex h-full min-w-0 flex-1 flex-col gap-6">
        <div className="flex h-16 flex-none items-center justify-center rounded-lg bg-[#D9D9D9]">
          <span className="text-sm font-medium text-white">2、章节概览栏</span>
        </div>
        <div className="flex min-h-0 flex-1 items-start justify-center rounded-lg bg-[#D9D9D9] p-6">
          <span className="text-sm font-medium text-white">3、题目列表</span>
        </div>
      </div>
    </div>
  );
}
