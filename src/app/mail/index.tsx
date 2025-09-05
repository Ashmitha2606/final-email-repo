"use client";
import { Mail } from "@/app/mail/components/mail";
import { useEffect, useState } from "react";

export default function MailPage() {
  const [defaultLayout, setDefaultLayout] = useState<number[] | undefined>(
    undefined,
  );
  const [defaultCollapsed, setDefaultCollapsed] = useState<boolean | undefined>(
    undefined,
  );

  useEffect(() => {
    // Get layout from localStorage on client side
    const layout = localStorage.getItem("react-resizable-panels:layout:mail");
    const collapsed = localStorage.getItem("react-resizable-panels:collapsed");

    setDefaultLayout(layout ? JSON.parse(layout) : undefined);
    setDefaultCollapsed(collapsed ? JSON.parse(collapsed) : undefined);
  }, []);

  return (
    <>
      <div className="md:hidden">
        <img
          src="/examples/mail-dark.png"
          width={1280}
          height={727}
          alt="Mail"
          className="hidden dark:block"
        />
        <img
          src="/examples/mail-light.png"
          width={1280}
          height={727}
          alt="Mail"
          className="block dark:hidden"
        />
      </div>
      <div className="hidden h-screen flex-col overflow-scroll md:flex">
        <Mail
          defaultLayout={defaultLayout}
          defaultCollapsed={defaultCollapsed}
          navCollapsedSize={4}
        />
      </div>
    </>
  );
}
