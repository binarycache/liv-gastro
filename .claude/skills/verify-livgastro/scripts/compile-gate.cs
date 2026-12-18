// Compile gate for the verify-livgastro Android build.
//
// Ninja starts one C++ compile per CPU thread plus two. On a 28-thread machine that is about 30 clang++ processes
// at once, each holding up to a gigabyte, and the machine runs out of memory: the Gradle daemon dies with
// "insufficient memory" and clang with "failed due to signal". CMake runs a compiler launcher in front of every
// compile when CMAKE_CXX_COMPILER_LAUNCHER (and the C twin) is set in the environment, so start-app.ps1 points both at this
// program. It lets at most LIVGASTRO_COMPILE_SLOTS (default 6) compiles run at the same time, whatever Ninja asks for.
//
// Usage (by CMake): compile-gate.exe <compiler> <compiler arguments...>. It returns the compiler's exit code, or 3 when no slot
// became free within 30 minutes.
using System;
using System.Diagnostics;
using System.Threading;

public static class CompileGate
{
    // The command line after our own program name, exactly as it was written (no re-quoting).
    static string Rest()
    {
        string cl = Environment.CommandLine;
        int i = 0;
        if (cl.Length > 0 && cl[0] == '"')
        {
            i = cl.IndexOf('"', 1);
            i = i < 0 ? cl.Length : i + 1;
        }
        else
        {
            while (i < cl.Length && cl[i] != ' ') i++;
        }
        return cl.Substring(i).TrimStart();
    }

    public static int Main()
    {
        string rest = Rest();
        if (rest.Length == 0) { Console.Error.WriteLine("compile-gate: no compiler given"); return 2; }

        string program, arguments;
        if (rest[0] == '"')
        {
            int end = rest.IndexOf('"', 1);
            if (end < 0) { Console.Error.WriteLine("compile-gate: unbalanced quote"); return 2; }
            program = rest.Substring(1, end - 1);
            arguments = rest.Substring(end + 1).TrimStart();
        }
        else
        {
            int end = rest.IndexOf(' ');
            program = end < 0 ? rest : rest.Substring(0, end);
            arguments = end < 0 ? "" : rest.Substring(end + 1);
        }

        int slots;
        if (!int.TryParse(Environment.GetEnvironmentVariable("LIVGASTRO_COMPILE_SLOTS"), out slots) || slots < 1) slots = 6;

        using (Semaphore gate = new Semaphore(slots, slots, "livgastro-verify-compile-gate"))
        {
            // A compile that never starts is a stuck build: fail with a clear message instead of waiting for ever.
            if (!gate.WaitOne(TimeSpan.FromMinutes(30)))
            {
                Console.Error.WriteLine("compile-gate: no compile slot became free within 30 minutes (LIVGASTRO_COMPILE_SLOTS=" + slots + "); another build is probably holding them");
                return 3;
            }
            try
            {
                ProcessStartInfo info = new ProcessStartInfo(program, arguments);
                info.UseShellExecute = false;
                using (Process p = Process.Start(info))
                {
                    p.WaitForExit();
                    return p.ExitCode;
                }
            }
            finally
            {
                gate.Release();
            }
        }
    }
}
