'use client'
import React, { useCallback, useEffect, useState } from "react";
import { Paper, List, ListItemAvatar, ListItemText, Avatar, Typography, Box, ListItemButton, Button, Dialog, DialogTitle, DialogContent, DialogActions, TextField, CircularProgress, ListItem } from "@mui/material";
import GroupIcon from "@mui/icons-material/Group";
import {GroupChatTabs} from "@app/components/GroupChatTabs";
import { getGroupExpenses, getGroups, joinGroup } from "@app/client/GroupClient";
import { Expense, Group } from "@app/schema/types";

const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.';

const AllGroupsList: React.FC = () => {
    const [groups, setGroups] = useState<Group[]>([]);
    const [listError, setListError] = useState('');
    const [currentGroup, setCurrentGroup] = useState<Group | null>(null);
    const [currentGroupExpenses, setCurrentGroupExpenses] = useState<Expense[]>([]);
    const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
    const [groupCode, setGroupCode] = useState('');
    const [isJoining, setIsJoining] = useState(false);
    const [joinError, setJoinError] = useState('');

    // Loaded in the browser, because only the browser has the session cookie.
    const loadGroups = useCallback(async () => {
        try {
            setGroups(await getGroups());
            setListError('');
        } catch (error) {
            setListError(errorMessage(error));
        }
    }, []);

    useEffect(() => { void loadGroups(); }, [loadGroups]);

    const openGroup = async (group: Group) => {
        try {
            setCurrentGroupExpenses(await getGroupExpenses(group.id));
            setCurrentGroup(group);
        } catch (error) {
            setListError(errorMessage(error));
        }
    };

    const openJoinDialog = (group: Group) => {
        setGroupCode('');
        setJoinError('');
        setSelectedGroup(group);
    };

    const handleJoinGroup = async () => {
        try {
            setIsJoining(true);
            setJoinError('');
            await joinGroup(groupCode);
            setSelectedGroup(null);
            await loadGroups();
        } catch (error) {
            setJoinError(errorMessage(error));
        } finally {
            setIsJoining(false);
        }
    };

    if (currentGroup) {
        return <GroupChatTabs expenseList={currentGroupExpenses} />
    }

    return (
    <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
      <Paper sx={{width: 480}}>
          <Typography variant="h6" sx={{p: 2}}>
              All Groups
          </Typography>
          {listError && <Typography color="error" sx={{px: 2}}>{listError}</Typography>}
          <List>
              {groups.map((group) => (
                  <ListItem
                      key={group.id}
                      secondaryAction={
                          group.isMember ? (
                              <Button 
                                  variant="outlined" 
                                  color="primary"
                                  size="small"
                                  onClick={() => openGroup(group)}
                              >
                                  View
                              </Button>
                          ) : (
                              <Button 
                                  variant="contained" 
                                  color="primary"
                                  size="small"
                                  onClick={() => openJoinDialog(group)}
                              >
                                  Join
                              </Button>
                          )
                      }
                  >
                      <ListItemButton onClick={() => group.isMember ? openGroup(group) : openJoinDialog(group)}>
                          <ListItemAvatar>
                              <Avatar>
                                  <GroupIcon/>
                              </Avatar>
                          </ListItemAvatar>
                          <ListItemText primary={group.name} secondary={group.description}/>
                      </ListItemButton>
                  </ListItem>
              ))}
          </List>
      </Paper>

      {/* Join Group Dialog */}
      <Dialog open={selectedGroup !== null} onClose={() => !isJoining && setSelectedGroup(null)}>
          <DialogTitle>Join {selectedGroup?.name}</DialogTitle>
          <DialogContent>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                  Ask a member for the group code.
              </Typography>
              {joinError && (
                  <Typography color="error" variant="body2" sx={{ mb: 2 }}>
                      {joinError}
                  </Typography>
              )}
              <TextField
                  autoFocus
                  margin="dense"
                  label="Group Code"
                  type="text"
                  fullWidth
                  variant="outlined"
                  value={groupCode}
                  onChange={(e) => setGroupCode(e.target.value)}
                  disabled={isJoining}
              />
          </DialogContent>
          <DialogActions>
              <Button 
                  onClick={() => setSelectedGroup(null)} 
                  disabled={isJoining}
              >
                  Cancel
              </Button>
              <Button 
                  onClick={handleJoinGroup} 
                  variant="contained" 
                  disabled={!groupCode || isJoining}
                  startIcon={isJoining ? <CircularProgress size={20} color="inherit" /> : null}
              >
                  {isJoining ? 'Joining...' : 'Join'}
              </Button>
          </DialogActions>
      </Dialog>
    </Box>
    );
};

export default AllGroupsList;

