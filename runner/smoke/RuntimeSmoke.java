public final class RuntimeSmoke {
    public static void main(String[] args) throws Exception {
        if (!"10001".equals(java.nio.file.Files.getAttribute(java.nio.file.Path.of("/proc/self"), "unix:uid").toString())) {
            throw new AssertionError("Unexpected process owner");
        }
        if (Math.addExact(20, 22) != 42) throw new AssertionError("Arithmetic failed");
        java.nio.file.Path scratch = java.nio.file.Files.createTempFile("codlumi-", ".txt");
        java.nio.file.Files.writeString(scratch, "ok");
        if (!"ok".equals(java.nio.file.Files.readString(scratch))) throw new AssertionError("Scratch failed");
        java.nio.file.Files.delete(scratch);
        System.out.println("CODLUMI_RUNTIME_SMOKE_PASSED");
    }
}
