import { Outlet } from "react-router-dom";
import Header from "@/components/Header";
import AccountMigrationDialog from "@/components/AccountMigrationDialog";
import { Box, Flex } from "@chakra-ui/react";
import "react-toastify/dist/ReactToastify.css";
import { ToastContainer } from "react-toastify";

const AppLayout = () => {
  return (
    <Flex direction="column" minH="100dvh" bg="bg">
      <Box position="sticky" top="0" left="0" width="100%" zIndex="1000">
        <Header />
      </Box>
      <AccountMigrationDialog />
      <ToastContainer
        position="bottom-left"
        theme="dark"
        toastClassName="text-sm"
      />
      <Box flex="1">
        <Outlet />
      </Box>
    </Flex>
  );
};

export default AppLayout;
